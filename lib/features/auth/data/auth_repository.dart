import 'package:dio/dio.dart';

class AuthRepository {
  const AuthRepository(this._dio);

  final Dio _dio;

  Future<Map<String, dynamic>> login({
    required String email,
    required String password,
  }) async {
    return _post(
      '/auth/login',
      {
        'email': email.trim().toLowerCase(),
        'password': password,
      },
    );
  }

  Future<Map<String, dynamic>> register({
    required String email,
    required String password,
    required String firstName,
    required String lastName,
  }) async {
    return _post(
      '/auth/register',
      {
        'email': email.trim().toLowerCase(),
        'password': password,
        'firstName': firstName.trim(),
        'lastName': lastName.trim(),
      },
    );
  }

  Future<Map<String, dynamic>> verifyEmail({
    required String token,
  }) async {
    return _post(
      '/auth/verify-email',
      {'token': token.trim()},
    );
  }

  Future<Map<String, dynamic>> resendVerification({
    required String email,
  }) async {
    return _post(
      '/auth/resend-verification',
      {'email': email.trim().toLowerCase()},
    );
  }

  Future<Map<String, dynamic>> _post(
    String path,
    Map<String, dynamic> data,
  ) async {
    final response = await _dio.post<dynamic>(
      path,
      data: data,
    );

    final responseData = response.data;

    if (responseData is! Map) {
      throw const FormatException(
        'The server returned an unexpected response.',
      );
    }

    return Map<String, dynamic>.from(responseData);
  }
}
