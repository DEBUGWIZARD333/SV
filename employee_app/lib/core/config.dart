class AppConfig {
  // Live Sports Valley backend hosted on Render.
  // Override anytime with --dart-define=API_BASE_URL=https://your-domain/api
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://sv-k5ek.onrender.com/api',
  );
}
