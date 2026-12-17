import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { User } from '../types';

interface AuthState {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
}

const storedUser = sessionStorage.getItem('rms_user') || localStorage.getItem('rms_user');
const storedToken =
  sessionStorage.getItem('rms_access_token') || localStorage.getItem('rms_access_token');

if (storedUser && storedToken) {
  sessionStorage.setItem('rms_user', storedUser);
  sessionStorage.setItem('rms_access_token', storedToken);
  const storedRefresh =
    sessionStorage.getItem('rms_refresh_token') || localStorage.getItem('rms_refresh_token');
  if (storedRefresh) sessionStorage.setItem('rms_refresh_token', storedRefresh);
}

const initialState: AuthState = {
  user: storedUser ? JSON.parse(storedUser) : null,
  accessToken: storedToken || null,
  isAuthenticated: Boolean(storedUser && storedToken),
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials(
      state,
      action: PayloadAction<{ user: User; accessToken: string; refreshToken?: string }>
    ) {
      state.user = action.payload.user;
      state.accessToken = action.payload.accessToken;
      state.isAuthenticated = true;
      const userJson = JSON.stringify(action.payload.user);
      sessionStorage.setItem('rms_user', userJson);
      sessionStorage.setItem('rms_access_token', action.payload.accessToken);
      localStorage.setItem('rms_user', userJson);
      localStorage.setItem('rms_access_token', action.payload.accessToken);
      if (action.payload.refreshToken) {
        sessionStorage.setItem('rms_refresh_token', action.payload.refreshToken);
        localStorage.setItem('rms_refresh_token', action.payload.refreshToken);
      }
    },
    updateUser(state, action: PayloadAction<User>) {
      state.user = action.payload;
      const userJson = JSON.stringify(action.payload);
      sessionStorage.setItem('rms_user', userJson);
      localStorage.setItem('rms_user', userJson);
    },
    logout(state) {
      state.user = null;
      state.accessToken = null;
      state.isAuthenticated = false;
      sessionStorage.removeItem('rms_user');
      sessionStorage.removeItem('rms_access_token');
      sessionStorage.removeItem('rms_refresh_token');
      localStorage.removeItem('rms_user');
      localStorage.removeItem('rms_access_token');
      localStorage.removeItem('rms_refresh_token');
    },
  },
});

export const { setCredentials, updateUser, logout } = authSlice.actions;
export default authSlice.reducer;
