const express = require('express');
const auth = require('../middleware/auth');

const router = express.Router();

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG_BASE = 'https://image.tmdb.org/t/p/w500';
const TMDB_BACKDROP_BASE = 'https://image.tmdb.org/t/p/w780';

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

  // Extract director (for Movie) or creator (for Series) when credits are present
  let author = 'Unknown';
  if (!isMovie && Array.isArray(item.created_by) && item.created_by.length > 0) {
    author = item.created_by.map((c) => c.name).filter(Boolean).join(', ');
  } else if (item.credits?.crew) {
    const director = item.credits.crew.find((c) => c.job === 'Director');
    if (director?.name) author = director.name;
  }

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

    // Fusion logic with local Story collection
    const mongoose = require('mongoose');
    const Story = mongoose.model('Story');
    const targetStoryType = mediaType === 'movie' ? 'Movie' : 'Series';
    const titles = results.map((r) => r.title);
    const localMatches = await Story.find({
      title: { $in: titles },
      type: targetStoryType,
    });

    const matchMap = {};
    localMatches.forEach((s) => {
      matchMap[s.title.toLowerCase()] = s._id;
    });

    results = results.map((r) => ({
      ...r,
      chrollomarkId: matchMap[r.title.toLowerCase()] || null,
    }));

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

// @route   GET /api/tmdb/media/:type/:id
// @desc    Get detailed Movie or Series info from TMDB
router.get('/media/:type/:id', auth, async (req, res) => {
  try {
    const mediaType = req.params.type === 'tv' ? 'tv' : 'movie';
    const { url, headers, hasCredentials } = getTmdbRequest(`/${mediaType}/${req.params.id}`, {
      append_to_response: 'credits',
    });

    if (!hasCredentials) {
      return res.status(503).json({
        message: 'TMDB_API_KEY or TMDB_ACCESS_TOKEN is not configured in server/.env',
      });
    }

    const response = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.status_message || `TMDB API Error (${response.status})`);
    }

    res.json({ media: normalizeTmdbItem(data, mediaType) });
  } catch (error) {
    console.error('TMDB Detail Error:', error.message);
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
