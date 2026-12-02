import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { offlineStore } from './offline';

const getBaseUrl = () => {
    // If an environment variable is provided (e.g. during EAS build), use it first
    if (process.env.EXPO_PUBLIC_API_URL) {
        return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, ''); // Remove trailing slash
    }

    if (Platform.OS === 'web') {
        if (
            typeof window !== 'undefined' &&
            (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
        ) {
            return 'http://localhost:5000';
        }
        return 'https://chrollomark.vercel.app';
    }

    // In Expo Go / Development
    if (__DEV__) {
        const hostUri = Constants.expoConfig?.hostUri || (Constants as any).manifest?.debuggerHost;
        if (hostUri) {
            const ip = hostUri.split(':')[0];
            return `http://${ip}:5000`;
        }
    }

    // Fallback for production APK
    return 'https://chrollomark.vercel.app';
};

export const BASE_URL = getBaseUrl();

class ApiService {
    private baseUrl: string;
    private token: string | null = null;

    constructor() {
        this.baseUrl = `${BASE_URL}/api`;
    }

    resolveImageUrl(path: string | null | undefined): string {
        if (!path) return '';

        // If it's already a full URL check if it's one of ours or needs proxying
        if (path.startsWith('http')) {
            const imageMarker = '/api/images/';
            if (path.includes(imageMarker)) {
                const parts = path.split(imageMarker);
                const relativePath = `${imageMarker}${parts[1]}`;
                return `${BASE_URL}${relativePath}`;
            }
            // Route MangaDex CDN images through our backend proxy so they bypass browser UA/CORS blocks
            if (path.includes('uploads.mangadex.org') || path.includes('mangadex.network')) {
                return `${BASE_URL}/api/images/proxy?url=${encodeURIComponent(path)}`;
            }
            return path;
        }
        
        // Handle relative local GridFS paths
        if (path.startsWith('/api/images/')) {
            return `${BASE_URL}${path}`;
        }
        
        return path;
    }

    async setToken(token: string | null) {
        this.token = token;
        if (token) {
            await AsyncStorage.setItem('auth_token', token);
        } else {
            await AsyncStorage.removeItem('auth_token');
        }
    }

    async getToken(): Promise<string | null> {
        if (this.token) return this.token;
        this.token = await AsyncStorage.getItem('auth_token');
        return this.token;
    }

    private async getHeaders(isFormData = false): Promise<Record<string, string>> {
        const token = await this.getToken();
        const headers: Record<string, string> = {};
        if (!isFormData) {
            headers['Content-Type'] = 'application/json';
        }
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
        return headers;
    }

    async request<T>(
        endpoint: string,
        options: {
            method?: string;
            body?: any;
            params?: Record<string, string>;
        } = {}
    ): Promise<T> {
        const { method = 'GET', body, params } = options;
        let url = `${this.baseUrl}${endpoint}`;

        if (params) {
            const queryString = new URLSearchParams(params).toString();
            url += `?${queryString}`;
        }

        const isFormData = body instanceof FormData;
        const headers = await this.getHeaders(isFormData);
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);

        let requestBody: any = undefined;
        if (body) {
            requestBody = isFormData ? body : JSON.stringify(body);
        }

        const config: RequestInit = {
            method,
            headers,
            signal: controller.signal,
            body: requestBody,
        };

        if (isFormData && Platform.OS !== 'web') {
            clearTimeout(timeout);
            return await this.uploadFormDataNative<T>(url, method, headers, body);
        }

        try {
            const response = await fetch(url, config);
            clearTimeout(timeout);
            return await this.handleResponse<T>(response, url);
        } catch (error: any) {
            clearTimeout(timeout);
            return await this.handleError<T>(error, url, method, body, isFormData);
        }
    }

    private uploadFormDataNative<T>(
        url: string,
        method: string,
        headers: Record<string, string>,
        body: FormData
    ): Promise<T> {
        return new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open(method, url);
            xhr.timeout = 30000;

            Object.entries(headers).forEach(([key, val]) => {
                if (key.toLowerCase() !== 'content-type') {
                    xhr.setRequestHeader(key, val);
                }
            });

            xhr.onload = async () => {
                let data: any;
                try {
                    data = JSON.parse(xhr.responseText || '{}');
                } catch {
                    data = { message: xhr.responseText || `Server returned ${xhr.status}` };
                }

                if (xhr.status >= 200 && xhr.status < 300) {
                    resolve(data as T);
                } else if (xhr.status === 401 && !url.includes('/auth/login')) {
                    await this.setToken(null);
                    reject(new Error('Session expired. Please log in again.'));
                } else {
                    reject(new Error(data?.message || `Request failed with status ${xhr.status}`));
                }
            };

            xhr.onerror = () => {
                reject(new Error('Cannot connect to the server. Please check your internet connection.'));
            };

            xhr.ontimeout = () => {
                reject(new Error('Connection timed out. The server is taking too long to respond.'));
            };

            xhr.send(body);
        });
    }

    private async handleResponse<T>(response: Response, url: string): Promise<T> {
        let data: any;
        const contentType = response.headers.get('content-type');

        try {
            if (contentType?.includes('application/json')) {
                data = await response.json();
            } else {
                const text = await response.text();
                data = { message: text || `Server returned ${response.status}` };
            }
        } catch (e) {
            console.error('API Response Parse Error:', e);
            data = { message: `Failed to parse response (Status: ${response.status})` };
        }

        if (!response.ok) {
            if (response.status === 401 && !url.includes('/auth/login')) {
                await this.setToken(null);
                throw new Error('Session expired. Please log in again.');
            }
            throw new Error(data.message || `Request failed with status ${response.status}`);
        }

        if (response.status >= 200 && response.status < 300 && url.includes('GET')) {
            await offlineStore.setCache(url, data);
        }

        return data as T;
    }

    private async handleError<T>(
        error: any,
        url: string,
        method: string,
        body: any,
        isFormData: boolean
    ): Promise<T> {
        if (error.name === 'AbortError') {
            throw new Error('Connection timed out. The server is taking too long to respond.');
        }

        const isNetworkError =
            error.message === 'Network request failed' ||
            error.message.includes('Network') ||
            error.message.includes('fetch');

        if (isNetworkError) {
            // Handle offline scenarios
            if (method === 'GET') {
                const cached = await offlineStore.getCache(url);
                if (cached) return cached as T;
                throw new Error('You appear to be offline and no cached data is available.');
            }

            // Sync queue for mutations
            if (['POST', 'PUT', 'DELETE'].includes(method) && !url.includes('/auth/') && !isFormData && body) {
                await this.queueMutation(url, method, body);
                throw new Error('Action saved locally. It will sync when you are back online.');
            }

            throw new Error('Cannot connect to the server. Please check your internet connection.');
        }

        throw error;
    }

    private async queueMutation(url: string, method: string, body: any) {
        let description = 'Update data';
        if (url.includes('progress')) description = 'Update progress';
        if (url.includes('collections')) description = 'Update collection';

        await offlineStore.addMutation({
            endpoint: url.replace(this.baseUrl, ''),
            options: { method, body },
            description
        });
    }

    async syncMutations(): Promise<number> {
        const mutations = await offlineStore.getPendingMutations();
        if (mutations.length === 0) return 0;

        let synced = 0;
        for (const m of mutations) {
            try {
                await this.request(m.endpoint, m.options);
                await offlineStore.removeMutation(m.id);
                synced++;
            } catch (err: any) {
                if (!err.message?.includes('Network')) {
                    await offlineStore.removeMutation(m.id);
                }
            }
        }
        return synced;
    }

    // Auth
    async register(username: string, email: string, password: string) {
        return this.request<{ token: string; user: any }>('/auth/register', {
            method: 'POST',
            body: { username, email, password },
        });
    }

    async login(email: string, password: string) {
        return this.request<{ token: string; user: any }>('/auth/login', {
            method: 'POST',
            body: { email, password },
        });
    }

    async getMe() {
        return this.request<any>('/auth/me');
    }

    async updateProfile(data: any) {
        return this.request<any>('/auth/profile', { method: 'PUT', body: data });
    }

    // Stories
    async createStory(data: any) {
        return this.request<any>('/stories', { method: 'POST', body: data });
    }

    async getStories(params?: { 
        page?: string; 
        limit?: string; 
        search?: string; 
        type?: string; 
        genre?: string; 
        sort?: string; 
        mangadexId?: string; 
        anilistId?: string;
    }) {
        return this.request<{ stories: any[]; totalPages: number; currentPage: number; total: number }>(
            '/stories',
            { params }
        );
    }

    async getStory(id: string) {
        return this.request<{ story: any; userProgress: any; friendsProgress: any[]; reviews: any[]; isRecommended: boolean }>(`/stories/${id}`);
    }

    async updateStory(id: string, data: any) {
        return this.request<any>(`/stories/${id}`, { method: 'PUT', body: data });
    }

    async deleteStory(id: string) {
        return this.request<any>(`/stories/${id}`, { method: 'DELETE' });
    }

    async likeStory(id: string) {
        return this.request<{ isLiked: boolean; isDisliked: boolean; likesCount: number; dislikesCount: number }>(`/stories/${id}/like`, { method: 'POST' });
    }

    async dislikeStory(id: string) {
        return this.request<{ isLiked: boolean; isDisliked: boolean; likesCount: number; dislikesCount: number }>(`/stories/${id}/dislike`, { method: 'POST' });
    }

    async recommendStory(storyId: string, message?: string) {
        return this.request<{ message: string; isRecommended: boolean }>('/social/recommend', { method: 'POST', body: { storyId, message } });
    }

    async getOpenLibraryBooks(params: { q?: string; page?: string }) {
        return this.request<{ results: any[]; pageInfo: { total: number; currentPage: number; hasNextPage: boolean } }>(
            '/openlibrary/books',
            { params }
        );
    }

    async getOpenLibraryWork(id: string) {
        return this.request<any>(`/openlibrary/work/${id}`);
    }

    async cloneOpenLibrary(data: {
        openLibraryId: string;
        title: string;
        description?: string;
        coverImage?: string;
        author?: string;
        genres?: string[];
        totalChapters?: number | null;
        year?: number | null;
    }) {
        return this.request<{ story: any; created: boolean; updated: boolean }>('/stories/clone-openlibrary', {
            method: 'POST',
            body: data,
        });
    }

    // Progress
    async updateProgress(data: {
        storyId: string;
        currentChapter?: number;
        currentSeason?: number;
        rewatchCount?: number;
        currentMinute?: number;
        status?: string;
        notes?: string;
        isFavorite?: boolean;
        rating?: number;
        isPrivate?: boolean;
    }) {
        return this.request<any>('/progress', { method: 'POST', body: data });
    }

    async getMyProgress(params?: { status?: string; favorite?: string; sort?: string }) {
        return this.request<any[]>('/progress', { params });
    }

    async getProgressStats() {
        return this.request<any>('/progress/stats');
    }

    async incrementChapter(progressId: string) {
        return this.request<any>(`/progress/${progressId}/increment`, { method: 'PUT' });
    }

    async decrementChapter(progressId: string) {
        return this.request<any>(`/progress/${progressId}/decrement`, { method: 'PUT' });
    }

    async toggleFavorite(storyId: string) {
        return this.request<{ isFavorite: boolean }>(`/progress/${storyId}/favorite`, { method: 'PUT' });
    }

    async reorderProgress(orderedIds: string[]) {
        return this.request<{ message: string }>('/progress/reorder', { method: 'PUT', body: { orderedIds } });
    }

    async removeFromLibrary(storyId: string) {
        return this.request<any>(`/progress/${storyId}`, { method: 'DELETE' });
    }

    async getUserProgress(userId: string, includePrivate?: boolean) {
        return this.request<any[]>(`/progress/user/${userId}`, {
            params: includePrivate ? { includePrivate: 'true' } : undefined
        });
    }

    // Reviews
    async createReview(data: { storyId: string; rating: number; title?: string; text?: string; spoiler?: boolean }) {
        return this.request<any>('/reviews', { method: 'POST', body: data });
    }

    async getStoryReviews(storyId: string, params?: { page?: string; limit?: string }) {
        return this.request<{ reviews: any[]; totalPages: number; total: number }>(
            `/reviews/story/${storyId}`,
            { params }
        );
    }

    async likeReview(reviewId: string) {
        return this.request<any>(`/reviews/${reviewId}/like`, { method: 'PUT' });
    }

    async dislikeReview(reviewId: string) {
        return this.request<any>(`/reviews/${reviewId}/dislike`, { method: 'PUT' });
    }

    async replyToReview(reviewId: string, text: string) {
        return this.request<any>(`/reviews/${reviewId}/reply`, { method: 'POST', body: { text } });
    }

    async deleteReviewReply(reviewId: string, replyId: string) {
        return this.request<any>(`/reviews/${reviewId}/reply/${replyId}`, { method: 'DELETE' });
    }

    async likeReviewReply(reviewId: string, replyId: string) {
        return this.request<any>(`/reviews/${reviewId}/reply/${replyId}/like`, { method: 'PUT' });
    }

    async dislikeReviewReply(reviewId: string, replyId: string) {
        return this.request<any>(`/reviews/${reviewId}/reply/${replyId}/dislike`, { method: 'PUT' });
    }

    async deleteReview(reviewId: string) {
        return this.request<any>(`/reviews/${reviewId}`, { method: 'DELETE' });
    }

    // Collections
    async createCollection(data: { name: string; description?: string; isPublic?: boolean; color?: string }) {
        return this.request<any>('/collections', { method: 'POST', body: data });
    }

    async getMyCollections() {
        return this.request<any[]>('/collections');
    }

    async getCollection(id: string) {
        return this.request<any>(`/collections/${id}`);
    }

    async updateCollection(id: string, data: any) {
        return this.request<any>(`/collections/${id}`, { method: 'PUT', body: data });
    }

    async addToCollection(collectionId: string, storyId: string) {
        return this.request<any>(`/collections/${collectionId}/stories`, {
            method: 'PUT',
            body: { storyId },
        });
    }

    async removeFromCollection(collectionId: string, storyId: string) {
        return this.request<any>(`/collections/${collectionId}/stories/${storyId}`, {
            method: 'DELETE',
        });
    }

    async deleteCollection(id: string) {
        return this.request<any>(`/collections/${id}`, { method: 'DELETE' });
    }

    async cloneCollection(id: string) {
        return this.request<any>(`/collections/${id}/clone`, { method: 'POST' });
    }

    async getUserCollections(userId: string) {
        return this.request<any[]>(`/collections/user/${userId}`);
    }

    // Social
    async searchUsers(query: string) {
        return this.request<any[]>('/social/search', { params: { q: query } });
    }

    async sendFriendRequest(userId: string) {
        return this.request<any>('/social/friend-request', { method: 'POST', body: { userId } });
    }

    async getFriendRequests() {
        return this.request<any[]>('/social/friend-requests');
    }

    async getSentFriendRequests() {
        return this.request<any[]>('/social/friend-requests/sent');
    }

    async respondToFriendRequest(requestId: string, action: 'accept' | 'decline') {
        return this.request<any>(`/social/friend-request/${requestId}`, {
            method: 'PUT',
            body: { action },
        });
    }

    async cancelFriendRequest(requestId: string) {
        return this.request<any>(`/social/friend-request/${requestId}`, { method: 'DELETE' });
    }

    async removeFriend(userId: string) {
        return this.request<any>(`/social/friend/${userId}`, { method: 'DELETE' });
    }

    async getFriends() {
        return this.request<any[]>('/social/friends');
    }

    async getUserProfile(userId: string) {
        return this.request<any>(`/social/user/${userId}`);
    }

    async getFriendsActivity() {
        return this.request<any[]>('/social/activity');
    }

    async getFeed() {
        return this.request<{ feed: any[]; recommendations: any[] }>('/social/feed');
    }

    async getBookmarks() {
        return this.request<any[]>('/bookmarks');
    }

    async addBookmark(data: { title: string; url: string; icon?: string }) {
        return this.request<any>('/bookmarks', { method: 'POST', body: data });
    }

    async deleteBookmark(id: string) {
        return this.request<any>(`/bookmarks/${id}`, { method: 'DELETE' });
    }

    async findStoryByExternalId(params: { mangadexId?: string; anilistId?: string; tmdbId?: string; type?: string }) {
        const data = await this.getStories(params as any);
        return data.stories[0] || null;
    }

    async getUserStats() {
        return this.request<any>('/progress/stats');
    }

    // MangaDex API (on-demand via proxy)
    async getMangaDexManga(params?: {
        title?: string;
        limit?: string;
        offset?: string;
        order?: string;
        orderDir?: string;
        status?: string;
        contentRating?: string;
        tags?: string;
    }) {
        return this.request<{ results: any[]; total: number; limit: number; offset: number }>('/mangadex/manga', { params });
    }

    async getMangaDexDetail(id: string) {
        return this.request<{ manga: any }>(`/mangadex/manga/${id}`);
    }

    async getMangaDexTags() {
        return this.request<{ tags: any[] }>('/mangadex/tags');
    }

    async getMangaDexChapters(mangadexId: string, lang = 'all', offset = '0') {
        return this.request<{ chapters: any[]; total: number }>('/mangadex/manga/' + mangadexId + '/chapters', {
            params: { translatedLanguage: lang, offset }
        });
    }

    async getMangaDexPages(chapterId: string) {
        return this.request<{ pages: string[]; dataSaverPages: string[]; hash: string }>('/mangadex/chapter/' + chapterId + '/pages');
    }

    // Clone a MangaDex manga into local DB
    async cloneMangaDex(manga: {
        mangadexId: string;
        title: string;
        description?: string;
        coverImage?: string;
        author?: string;
        status?: string;
        totalChapters?: string;
        genres?: string[];
        year?: number;
        contentRating?: string;
    }) {
        return this.request<{ story: any; created: boolean; updated: boolean }>('/stories/clone-mangadex', {
            method: 'POST',
            body: manga,
        });
    }

    // Support & DevLog
    async submitFeedback(data: { content: string; category?: string }) {
        return this.request<any>('/support/feedback', { method: 'POST', body: data });
    }

    async submitBugReport(data: FormData | { title: string; description: string; images?: string[]; deviceInfo?: string }) {
        return this.request<any>('/support/bug-report', { method: 'POST', body: data });
    }

    async getDevLogs() {
        return this.request<any[]>('/devlog');
    }

    async getAllFeedback() {
        return this.request<any[]>('/support/feedback');
    }

    async updateFeedback(id: string, data: { status?: string; adminNotes?: string }) {
        return this.request<any>(`/support/feedback/${id}`, { method: 'PATCH', body: data });
    }

    async deleteFeedback(id: string) {
        return this.request<any>(`/support/feedback/${id}`, { method: 'DELETE' });
    }

    async getAllBugReports() {
        return this.request<any[]>('/support/bug-reports');
    }

    async updateBugReport(id: string, data: { status?: string; adminNotes?: string }) {
        return this.request<any>(`/support/bug-reports/${id}`, { method: 'PATCH', body: data });
    }

    async deleteBugReport(id: string) {
        return this.request<any>(`/support/bug-reports/${id}`, { method: 'DELETE' });
    }

    // Content Reports (Media, Reviews, Replies, Users)
    async submitContentReport(data: {
        targetType: 'story' | 'review' | 'reply' | 'user';
        targetId: string;
        parentId?: string;
        targetLabel?: string;
        reason: string;
        details?: string;
    }) {
        return this.request<{ message: string; report: any }>('/reports', { method: 'POST', body: data });
    }

    async getAdminContentReports(params?: { status?: string; targetType?: string }) {
        return this.request<any[]>('/reports/admin', { params });
    }

    async updateAdminContentReport(id: string, status: 'pending' | 'reviewed' | 'resolved' | 'dismissed') {
        return this.request<any>(`/reports/admin/${id}`, { method: 'PUT', body: { status } });
    }

    async deleteAdminContentReport(id: string) {
        return this.request<{ message: string }>(`/reports/admin/${id}`, { method: 'DELETE' });
    }

    // AniList API
    async getAniListMedia(params?: { search?: string; page?: string; perPage?: string; type?: string; format?: string; contentRating?: string; genres?: string }) {
        return this.request<{ results: any[]; pageInfo: any }>('/anilist/search', { params });
    }

    async getAniListDetail(id: string) {
        return this.request<{ media: any }>(`/anilist/media/${id}`);
    }

    async cloneAniList(media: {
        anilistId: number;
        title: string;
        description?: string;
        coverImage?: string;
        type?: string;
        genres?: string[];
        status?: string;
        totalChapters?: number;
        year?: number;
        author?: string;
        contentRating?: string;
    }) {
        return this.request<{ story: any; created: boolean; updated: boolean }>('/stories/clone-anilist', {
            method: 'POST',
            body: media,
        });
    }

    // TMDB API (Movies & Series)
    async getTmdbMedia(params?: { search?: string; page?: string; type?: 'movie' | 'tv'; includeAdult?: string }) {
        return this.request<{ results: any[]; pageInfo: any; missingKey?: boolean; message?: string }>('/tmdb/search', { params });
    }

    async getTmdbDetail(mediaType: 'movie' | 'tv', id: string) {
        return this.request<{ media: any }>(`/tmdb/media/${mediaType}/${id}`);
    }

    async cloneTmdb(media: {
        tmdbId: number;
        title: string;
        description?: string;
        coverImage?: string;
        type?: 'Movie' | 'Series';
        genres?: string[];
        status?: string;
        totalChapters?: number;
        totalSeasons?: number;
        year?: number;
        author?: string;
        contentRating?: string;
    }) {
        return this.request<{ story: any; created: boolean; updated: boolean }>('/stories/clone-tmdb', {
            method: 'POST',
            body: media,
        });
    }
}

export const api = new ApiService();
