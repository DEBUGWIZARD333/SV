import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import '../core/config.dart';

class ApiService {
  static const _storage = FlutterSecureStorage();
  static const _tokenKey = 'sv_employee_token';

  static Future<String?> getToken() => _storage.read(key: _tokenKey);

  static Future<void> saveToken(String token) =>
      _storage.write(key: _tokenKey, value: token);

  static Future<void> clearToken() => _storage.delete(key: _tokenKey);

  static Future<Map<String, dynamic>> _request(
    String method,
    String path, {
    Map<String, dynamic>? body,
  }) async {
    final token = await getToken();
    final uri = Uri.parse('${AppConfig.apiBaseUrl}$path');
    final headers = <String, String>{
      'Content-Type': 'application/json',
      if (token != null && token.isNotEmpty) 'Authorization': 'Bearer $token',
    };

    http.Response res;
    if (method == 'GET') {
      res = await http.get(uri, headers: headers);
    } else {
      res = await http.post(
        uri,
        headers: headers,
        body: jsonEncode(body ?? {}),
      );
    }

    final data = jsonDecode(res.body.isEmpty ? '{}' : res.body) as Map<String, dynamic>;
    if (res.statusCode == 401) {
      await clearToken();
    }
    if (res.statusCode >= 400) {
      throw Exception(data['error'] ?? 'Request failed (${res.statusCode})');
    }
    return data;
  }

  static Future<Map<String, dynamic>> login(String employeeCode, String password) async {
    final data = await _request('POST', '/auth/login', body: {
      'employeeCode': employeeCode.trim().toUpperCase(),
      'password': password,
    });
    final user = data['user'] as Map<String, dynamic>;
    if (user['role'] != 'EMPLOYEE') {
      throw Exception('Please use the Admin Web Dashboard for Super Admin login.');
    }
    await saveToken(data['token'] as String);
    return data;
  }

  static Future<void> logout() async {
    try {
      await _request('POST', '/auth/logout');
    } catch (_) {}
    await clearToken();
  }

  static Future<Map<String, dynamic>> getMe() => _request('GET', '/auth/me');
  static Future<Map<String, dynamic>> getToday() => _request('GET', '/employee/today');
  static Future<Map<String, dynamic>> clockIn() => _request('POST', '/employee/clock-in');
  static Future<Map<String, dynamic>> clockOut() => _request('POST', '/employee/clock-out');
  static Future<Map<String, dynamic>> startInterval(String type, String reason) =>
      _request('POST', '/employee/intervals/start', body: {'type': type, 'reason': reason});
  static Future<Map<String, dynamic>> endInterval() =>
      _request('POST', '/employee/intervals/end');
  static Future<Map<String, dynamic>> getHistory() => _request('GET', '/employee/history');
}
