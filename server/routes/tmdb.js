const express = require('express');
const auth = require('../middleware/auth');

const router = express.Router();

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG_BASE = 'https://image.tmdb.org/t/p/w500';
const TMDB_BACKDROP_BASE = 'https://image.tmdb.org/t/p/w780';

// Lightweight in-memory cache for TMDB detail/credits lookups (1 hour TTL)
const tmdbDetailCache = new Map();
const TMDB_CACHE_TTL_MS = 60 * 60 * 1000;

// Standard TMDB genre ID -> name map (Movies & TV combined)
const TMDB_GENRE_MAP = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  10770: 'TV Movie',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
  10759: 'Action & Adventure',
  10762: 'Kids',
  10763: 'News',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'War & Politics',
};

const getTmdbRequest = (path, params = {}) => {
  const apiKey = process.env.TMDB_API_KEY;
  const accessToken = process.env.TMDB_ACCESS_TOKEN;

  const url = new URL(`${TMDB_BASE}${path}`);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      url.searchParams.append(k, String(v));
    }
  });

  const headers = { Accept: 'application/json' };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  } else if (apiKey) {
    url.searchParams.append('api_key', apiKey);
  }

  return { url: url.toString(), headers, hasCredentials: Boolean(accessToken || apiKey) };
};

const mapTmdbStatus = (status, mediaType) => {
  if (mediaType === 'movie') {
    return status === 'Released' ? 'Completed' : 'Ongoing';
  }
  switch (status) {
    case 'Ended':
      return 'Completed';
    case 'Canceled':
      return 'Cancelled';
    case 'Returning Series':
    case 'In Production':
    case 'Planned':
    default:
      return 'Ongoing';
  }
};

const normalizeTmdbItem = (item, mediaType) => {
  const isMovie = mediaType === 'movie';
  const title = isMovie ? (item.title || item.original_title || 'Untitled') : (item.name || item.original_name || 'Untitled');
  const dateStr = isMovie ? item.release_date : item.first_air_date;
  const year = dateStr ? parseInt(dateStr.slice(0, 4), 10) : null;

  const genres = Array.isArray(item.genres)
    ? item.genres.map((g) => g.name).filter(Boolean)
    : (item.genre_ids || []).map((id) => TMDB_GENRE_MAP[id]).filter(Boolean);

  // Extract director (for Movie) or creator (for Series) when credits/details are present
  let author = 'Unknown';
  if (!isMovie && Array.isArray(item.created_by) && item.created_by.length > 0) {
    author = item.created_by.map((c) => c.name).filter(Boolean).join(', ');
  } else if (Array.isArray(item.credits?.crew) && item.credits.crew.length > 0) {
    const directors = item.credits.crew.filter((c) => c.job === 'Director' || c.job === 'Series Director');
    if (directors.length > 0) {
      author = directors.slice(0, 2).map((d) => d.name).filter(Boolean).join(', ');
    } else {
      const exec = item.credits.crew.find((c) => c.job === 'Executive Producer' || c.job === 'Producer');
      if (exec?.name) author = exec.name;
    }
  }
  if (author === 'Unknown' && Array.isArray(item.production_companies) && item.production_companies.length > 0) {
    author = item.production_companies[0].name || 'Unknown';
  }

  const seasons = !isMovie && Array.isArray(item.seasons)
    ? item.seasons
        .filter((s) => Number(s?.season_number) > 0)
        .map((s) => ({
          seasonNumber: Number(s.season_number),
          name: s.name || `Season ${s.season_number}`,
          episodeCount: Number(s.episode_count) || 0,
          airDate: s.air_date || '',
          posterUrl: s.poster_path ? `${TMDB_IMG_BASE}${s.poster_path}` : '',
          overview: s.overview || '',
        }))
        .sort((a, b) => a.seasonNumber - b.seasonNumber)
    : [];

  return {
    id: item.id,
    mediaType, // 'movie' | 'tv'
    title,
    description: item.overview || '',
    coverUrl: item.poster_path ? `${TMDB_IMG_BASE}${item.poster_path}` : '',
    bannerImage: item.backdrop_path ? `${TMDB_BACKDROP_BASE}${item.backdrop_path}` : '',
    type: isMovie ? 'Movie' : 'Series',
    genres,
    status: item.status ? mapTmdbStatus(item.status, mediaType) : (isMovie ? 'Completed' : 'Ongoing'),
    year: Number.isNaN(year) ? null : year,
    averageRating: item.vote_average ? Math.round((item.vote_average / 2) * 10) / 10 : 0, // 0-10 -> 0-5
    totalChapters: isMovie ? 1 : (item.number_of_episodes || null),
    totalSeasons: isMovie ? null : (item.number_of_seasons || null),
    seasons,
    author,
    contentRating: item.adult ? 'erotica' : 'safe',
  };
};

// @route   GET /api/tmdb/search
// @desc    Search or discover Movies & TV Series on TMDB
router.get('/search', auth, async (req, res) => {
  try {
    const { search = '', page = '1', type = 'movie', includeAdult = 'false' } = req.query;
    const mediaType = type === 'tv' ? 'tv' : 'movie';

    const endpoint = search.trim() ? `/search/${mediaType}` : `/discover/${mediaType}`;
    const queryParams = search.trim()
      ? { query: search.trim(), page, include_adult: includeAdult }
      : { sort_by: 'popularity.desc', page, include_adult: includeAdult };

    const { url, headers, hasCredentials } = getTmdbRequest(endpoint, queryParams);
    if (!hasCredentials) {
      return res.json({
        results: [],
        pageInfo: { total: 0, currentPage: 1, lastPage: 1, hasNextPage: false },
        missingKey: true,
        message: 'TMDB_API_KEY or TMDB_ACCESS_TOKEN is not configured in server/.env',
      });
    }

    const response = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.status_message || `TMDB API Error (${response.status})`);
    }

    let results = (data.results || []).map((item) => normalizeTmdbItem(item, mediaType));

    // Enrich search/discover results in parallel with director/creator & season counts
    const enriched = await Promise.allSettled(
      results.map(async (r) => {
        try {
          const detail = await fetchTmdbDetail(mediaType, r.id);
          if (!detail) return r;
          return {
            ...r,
            author: detail.author && detail.author !== 'Unknown' ? detail.author : r.author,
            totalChapters: detail.totalChapters ?? r.totalChapters,
            totalSeasons: detail.totalSeasons ?? r.totalSeasons,
            status: detail.status || r.status,
          };
        } catch {
          return r;
        }
      })
    );
    results = enriched.map((entry, idx) => (entry.status === 'fulfilled' ? entry.value : results[idx]));

    // Fusion logic with local Story collection
    const mongoose = require('mongoose');
    const Story = mongoose.model('Story');
    const targetStoryType = mediaType === 'movie' ? 'Movie' : 'Series';
    const tmdbIds = results.map((r) => Number(r.id)).filter(Boolean);
    const titles = results.map((r) => r.title);
    const localMatches = await Story.find({
      type: targetStoryType,
      $or: [
        { tmdbId: { $in: tmdbIds } },
        { title: { $in: titles } },
      ],
    });

    results = results.map((r) => {
      const exactIdMatch = localMatches.find(
        (s) => s.tmdbId && Number(s.tmdbId) === Number(r.id)
      );
      const titleYearMatch = !exactIdMatch
        ? localMatches.find((s) => {
            if (s.tmdbId) return false;
            if (s.title.toLowerCase() !== r.title.toLowerCase()) return false;
            if (s.year && r.year && Math.abs(Number(s.year) - Number(r.year)) > 1) return false;
            return true;
          })
        : null;
      const matched = exactIdMatch || titleYearMatch;
      return {
        ...r,
        chrollomarkId: matched ? matched._id : null,
      };
    });

    const currentPage = data.page || parseInt(page, 10) || 1;
    const totalPages = Math.min(data.total_pages || 1, 500);

    res.json({
      results,
      pageInfo: {
        total: data.total_results || 0,
        currentPage,
        lastPage: totalPages,
        hasNextPage: currentPage < totalPages,
      },
    });
  } catch (error) {
    console.error('TMDB Search Error:', error.message);
    res.status(500).json({ message: error.message });
  }
});

async function fetchTmdbDetail(mediaType, id) {
  const normalizedType = mediaType === 'tv' || mediaType === 'Series' ? 'tv' : 'movie';
  const cacheKey = `${normalizedType}:${id}`;
  const cached = tmdbDetailCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < TMDB_CACHE_TTL_MS) {
    return cached.data;
  }

  const { url, headers, hasCredentials } = getTmdbRequest(`/${normalizedType}/${id}`, {
    append_to_response: 'credits',
  });
  if (!hasCredentials) return null;

  const response = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.status_message || `TMDB API Error (${response.status})`);
  }
  const normalized = normalizeTmdbItem(data, normalizedType);
  if (tmdbDetailCache.size >= 500) {
    const oldestKey = tmdbDetailCache.keys().next().value;
    if (oldestKey) tmdbDetailCache.delete(oldestKey);
  }
  tmdbDetailCache.set(cacheKey, { data: normalized, ts: Date.now() });
  return normalized;
}

// @route   GET /api/tmdb/media/:type/:id
// @desc    Get detailed Movie or Series info from TMDB
router.get('/media/:type/:id', auth, async (req, res) => {
  try {
    const mediaType = req.params.type === 'tv' ? 'tv' : 'movie';
    const media = await fetchTmdbDetail(mediaType, req.params.id);

    if (!media) {
      return res.status(503).json({
        message: 'TMDB_API_KEY or TMDB_ACCESS_TOKEN is not configured in server/.env',
      });
    }

    res.json({ media });
  } catch (error) {
    console.error('TMDB Detail Error:', error.message);
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
module.exports.fetchTmdbDetail = fetchTmdbDetail;
