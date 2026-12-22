import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class TokenStorage {
  const TokenStorage();

  static const FlutterSecureStorage _storage = FlutterSecureStorage();

  static const String _accessTokenKey = 'kurba_access_token';
  static const String _userProfileKey = 'kurba_user_profile';

  Future<void> saveAccessToken(String token) async {
    await _storage.write(
      key: _accessTokenKey,
      value: token,
    );
  }

  Future<String?> readAccessToken() async {
    return _storage.read(key: _accessTokenKey);
  }

  Future<void> saveUser(Map<String, dynamic> user) async {
    await _storage.write(
      key: _userProfileKey,
      value: jsonEncode(user),
    );
  }

  Future<Map<String, dynamic>?> readUser() async {
    final value = await _storage.read(key: _userProfileKey);

    if (value == null || value.isEmpty) {
      return null;
    }

    try {
      final decoded = jsonDecode(value);

      if (decoded is Map) {
        return Map<String, dynamic>.from(decoded);
      }
    } catch (_) {
      // Invalid stored profile is discarded below.
    }

    await _storage.delete(key: _userProfileKey);
    return null;
  }

  Future<void> deleteAccessToken() async {
    await _storage.delete(key: _accessTokenKey);
  }

  Future<void> deleteSession() async {
    await _storage.delete(key: _accessTokenKey);
    await _storage.delete(key: _userProfileKey);
  }
}
