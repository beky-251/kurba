import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/storage/token_storage.dart';
import '../data/auth_repository.dart';

final authRepositoryProvider = Provider<AuthRepository>((ref) {
  return AuthRepository(ref.watch(dioProvider));
});

class AuthSession {
  const AuthSession({
    required this.accessToken,
    required this.user,
  });

  final String accessToken;
  final Map<String, dynamic> user;
}

final authProvider =
    AsyncNotifierProvider<AuthController, AuthSession?>(
  AuthController.new,
);

class AuthController extends AsyncNotifier<AuthSession?> {
  late final AuthRepository _repository;
  late final TokenStorage _tokenStorage;

  @override
  Future<AuthSession?> build() async {
    _repository = ref.watch(authRepositoryProvider);
    _tokenStorage = ref.watch(tokenStorageProvider);

    return _restoreSession();
  }

  Future<AuthSession?> _restoreSession() async {
    final token = await _tokenStorage.readAccessToken();

    if (token == null || token.isEmpty || !_isTokenValid(token)) {
      await _tokenStorage.deleteSession();
      return null;
    }

    final user = await _tokenStorage.readUser();

    if (user == null) {
      await _tokenStorage.deleteSession();
      return null;
    }

    return AuthSession(
      accessToken: token,
      user: user,
    );
  }

  bool _isTokenValid(String token) {
    try {
      final parts = token.split('.');

      if (parts.length != 3) return false;

      final normalized = base64Url.normalize(parts[1]);
      final payload = jsonDecode(
        utf8.decode(base64Url.decode(normalized)),
      );

      if (payload is! Map<String, dynamic>) return false;

      final expiration = payload['exp'];

      if (expiration is! num) return false;

      final expiryDate = DateTime.fromMillisecondsSinceEpoch(
        expiration.toInt() * 1000,
      );

      return expiryDate.isAfter(DateTime.now());
    } catch (_) {
      return false;
    }
  }

  Future<void> login({
    required String email,
    required String password,
  }) async {

    try {
      final response = await _repository.login(
        email: email,
        password: password,
      );

      final token = response['accessToken'];
      final userData = response['user'];

      if (token is! String || token.isEmpty || !_isTokenValid(token)) {
        throw const FormatException(
          'The server returned an invalid or expired access token.',
        );
      }

      if (userData is! Map) {
        throw const FormatException(
          'The server returned an invalid user profile.',
        );
      }

      final user = Map<String, dynamic>.from(userData);

      await _tokenStorage.saveAccessToken(token);
      await _tokenStorage.saveUser(user);

      state = AsyncData(
        AuthSession(
          accessToken: token,
          user: user,
        ),
      );
    } catch (_) {
      await _tokenStorage.deleteSession();
      state = const AsyncData(null);
      rethrow;
    }
  }

  Future<void> logout() async {
    await _tokenStorage.deleteSession();
    state = const AsyncData(null);
  }
}


