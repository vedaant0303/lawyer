/**
 * Sambidhan AI - Authentication Service
 * Handles user authentication with the backend API
 */

class AuthService {
    constructor() {
        this.baseUrl = window.CONFIG?.BACKEND_API_URL || 'https://bcat-api-server-5a8bd4496e19.herokuapp.com/api';
        this.tokenKey = 'sambidhan_auth_token';
        this.userKey = 'sambidhan_user';
    }

    /**
     * Register a new user
     */
    async register(userData) {
        try {
            const response = await fetch(`${this.baseUrl}/auth/register`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    name: userData.name || `${userData.firstName} ${userData.lastName}`,
                    email: userData.email,
                    password: userData.password,
                    profession: userData.profession || 'other'
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || data.error || 'Registration failed');
            }

            // Store token and user data
            if (data.token) {
                this.setToken(data.token);
                this.setUser(data.user || data.data?.user);
            }

            return {
                success: true,
                data: data.data || data,
                message: data.message || 'Registration successful'
            };

        } catch (error) {
            console.error('Registration error:', error);
            return {
                success: false,
                error: error.message || 'Registration failed. Please try again.'
            };
        }
    }

    /**
     * Login user
     */
    async login(email, password) {
        try {
            const response = await fetch(`${this.baseUrl}/auth/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ email, password })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || data.error || 'Login failed');
            }

            // Store token and user data
            if (data.token) {
                this.setToken(data.token);
                this.setUser(data.user || data.data?.user);
            }

            return {
                success: true,
                data: data.data || data,
                message: data.message || 'Login successful'
            };

        } catch (error) {
            console.error('Login error:', error);
            return {
                success: false,
                error: error.message || 'Login failed. Please check your credentials.'
            };
        }
    }

    /**
     * Logout user
     */
    async logout() {
        try {
            const token = this.getToken();

            if (token) {
                // Try to call logout endpoint
                await fetch(`${this.baseUrl}/auth/logout`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    }
                }).catch(() => { }); // Ignore errors
            }
        } catch (error) {
            console.error('Logout error:', error);
        } finally {
            // Always clear local storage
            this.clearSession();
        }

        return { success: true };
    }

    /**
     * Get current user profile
     */
    async getProfile() {
        try {
            const token = this.getToken();
            if (!token) {
                throw new Error('Not authenticated');
            }

            const response = await fetch(`${this.baseUrl}/auth/profile`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || 'Failed to get profile');
            }

            // Update stored user
            this.setUser(data.user || data.data?.user || data);

            return {
                success: true,
                data: data.data || data
            };

        } catch (error) {
            console.error('Get profile error:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Forgot password
     */
    async forgotPassword(email) {
        try {
            const response = await fetch(`${this.baseUrl}/auth/forgot-password`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ email })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || 'Request failed');
            }

            return {
                success: true,
                message: data.message || 'Password reset email sent'
            };

        } catch (error) {
            console.error('Forgot password error:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Check if user is authenticated
     */
    isAuthenticated() {
        const token = this.getToken();
        const user = this.getUser();
        return !!(token && user);
    }

    /**
     * Get stored token
     */
    getToken() {
        return localStorage.getItem(this.tokenKey);
    }

    /**
     * Set token
     */
    setToken(token) {
        localStorage.setItem(this.tokenKey, token);
    }

    /**
     * Get stored user
     */
    getUser() {
        const userStr = localStorage.getItem(this.userKey);
        try {
            return userStr ? JSON.parse(userStr) : null;
        } catch {
            return null;
        }
    }

    /**
     * Set user
     */
    setUser(user) {
        if (user) {
            localStorage.setItem(this.userKey, JSON.stringify(user));
        }
    }

    /**
     * Clear session
     */
    clearSession() {
        localStorage.removeItem(this.tokenKey);
        localStorage.removeItem(this.userKey);
        localStorage.removeItem('demo_user');
        localStorage.removeItem('is_demo_mode');
    }

    /**
     * Add auth header to fetch requests
     */
    getAuthHeaders() {
        const token = this.getToken();
        return token ? {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
        } : {
            'Content-Type': 'application/json'
        };
    }

    /**
     * Authenticated API request
     */
    async authFetch(url, options = {}) {
        const token = this.getToken();

        const headers = {
            'Content-Type': 'application/json',
            ...options.headers
        };

        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        const response = await fetch(`${this.baseUrl}${url}`, {
            ...options,
            headers
        });

        // Handle 401 unauthorized
        if (response.status === 401) {
            this.clearSession();
            window.location.href = 'login.html';
            throw new Error('Session expired. Please login again.');
        }

        return response;
    }
}

// Create and export global instance
const authService = new AuthService();
window.authService = authService;
