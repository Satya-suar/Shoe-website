// src/app/Common-Service/auth.config.ts
// ONE place to switch between the fake (mock) auth and your real API.

export const AUTH_CONFIG = {
  // Real ASP.NET Core API
  useMock: false,

  // Shared deployed backend
  apiRoot: 'https://shoewebsite-api.runasp.net/api',

  endpoints: {
    login: '/Auth/login',
    register: '/Auth/register',
    myAccount: '/Auth/my-account'
  },

  storageKey: 'luxekart_auth',

  // Mock mode only
  mockUsersKey: 'luxekart_mock_users',

  demo: {
    name: 'Demo Member',
    email: 'demo@luxekart.com',
    password: 'Luxe@123'
  }
};
