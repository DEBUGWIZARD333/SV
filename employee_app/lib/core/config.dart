class AppConfig {
  // Android emulator uses 10.0.2.2 to reach host localhost:5000.
  // iOS simulator can use http://127.0.0.1:5000/api.
  // Production: pass --dart-define=API_BASE_URL=https://your-domain/api
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:5000/api',
  );
}
