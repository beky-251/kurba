import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../storage/token_storage.dart';

const String _configuredApiUrl = String.fromEnvironment(
  'KURBA_API_URL',
);

String get kurbaApiBaseUrl {
  if (_configuredApiUrl.trim().isNotEmpty) {
    return _configuredApiUrl.trim().replaceFirst(RegExp(r'/+$'), '');
  }

  if (kIsWeb) {
    return 'http://localhost:3000/api';
  }

  if (defaultTargetPlatform == TargetPlatform.android) {
    return 'http://10.0.2.2:3000/api';
  }

  return 'http://localhost:3000/api';
}

final tokenStorageProvider = Provider<TokenStorage>((ref) {
  return const TokenStorage();
});

final dioProvider = Provider<Dio>((ref) {
  final tokenStorage = ref.watch(tokenStorageProvider);

  final dio = Dio(
    BaseOptions(
      baseUrl: kurbaApiBaseUrl,
      connectTimeout: const Duration(seconds: 15),
      receiveTimeout: const Duration(seconds: 20),
      sendTimeout: const Duration(seconds: 20),
      headers: const {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
    ),
  );

  dio.interceptors.add(
    InterceptorsWrapper(
      onRequest: (options, handler) async {
        try {
          final token = await tokenStorage.readAccessToken();

          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }

          handler.next(options);
        } catch (error) {
          handler.reject(
            DioException(
              requestOptions: options,
              error: error,
              message: 'Unable to access secure authentication storage.',
            ),
          );
        }
      },
    ),
  );

  ref.onDispose(() {
    dio.close();
  });

  return dio;
});
