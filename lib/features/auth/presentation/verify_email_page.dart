import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../providers/auth_provider.dart';

class VerifyEmailPage extends ConsumerStatefulWidget {
  const VerifyEmailPage({
    this.initialToken,
    super.key,
  });

  final String? initialToken;

  @override
  ConsumerState<VerifyEmailPage> createState() => _VerifyEmailPageState();
}

class _VerifyEmailPageState extends ConsumerState<VerifyEmailPage> {
  final _tokenController = TextEditingController();
  final _emailController = TextEditingController();

  bool _isVerifying = false;
  bool _isResending = false;
  bool _isVerified = false;

  @override
  void initState() {
    super.initState();
    _tokenController.text = widget.initialToken ?? '';
  }

  @override
  void dispose() {
    _tokenController.dispose();
    _emailController.dispose();
    super.dispose();
  }

  String _errorMessage(Object error) {
    if (error is DioException) {
      final statusCode = error.response?.statusCode;

      if (statusCode == 400) {
        return 'This verification link is invalid or expired.';
      }

      if (statusCode == 429) {
        return 'Too many attempts. Please wait and try again.';
      }

      if (statusCode != null && statusCode >= 500) {
        return 'The server is temporarily unavailable. Please try again later.';
      }

      if (error.type == DioExceptionType.connectionTimeout ||
          error.type == DioExceptionType.receiveTimeout ||
          error.type == DioExceptionType.sendTimeout ||
          error.type == DioExceptionType.connectionError) {
        return 'Unable to connect. Check your internet connection.';
      }
    }

    if (error is FormatException) {
      return 'The server returned an unexpected response.';
    }

    return 'The request could not be completed. Please try again.';
  }

  void _showMessage(String message) {
    if (!mounted) return;

    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(content: Text(message)),
      );
  }

  Future<void> _verifyEmail() async {
    if (_isVerifying || _isVerified) return;

    final token = _tokenController.text.trim();

    if (!RegExp(r'^[A-Za-z0-9_-]{43}$').hasMatch(token)) {
      _showMessage('Enter a valid 43-character verification token.');
      return;
    }

    setState(() => _isVerifying = true);

    try {
      final response = await ref
          .read(authRepositoryProvider)
          .verifyEmail(token: token);

      if (!mounted) return;

      if (response['verified'] != true) {
        throw const FormatException(
          'The server returned an unexpected verification response.',
        );
      }

      setState(() => _isVerified = true);

      _showMessage(
        response['message'] is String
            ? response['message'] as String
            : 'Your email address has been verified. You can now log in.',
      );
    } catch (error) {
      _showMessage(_errorMessage(error));
    } finally {
      if (mounted) {
        setState(() => _isVerifying = false);
      }
    }
  }

  Future<void> _resendVerification() async {
    if (_isResending) return;

    final email = _emailController.text.trim();

    if (email.isEmpty ||
        !RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(email)) {
      _showMessage('Enter a valid email address.');
      return;
    }

    setState(() => _isResending = true);

    try {
      final response = await ref
          .read(authRepositoryProvider)
          .resendVerification(email: email);

      if (!mounted) return;

      _showMessage(
        response['message'] is String
            ? response['message'] as String
            : 'If an eligible account exists, verification instructions will be sent.',
      );
    } catch (error) {
      _showMessage(_errorMessage(error));
    } finally {
      if (mounted) {
        setState(() => _isResending = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    const navy = Color(0xFF101827);
    const amber = Color(0xFFF59E0B);

    return Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        foregroundColor: navy,
        elevation: 0,
        title: const Text('Email verification'),
      ),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Form(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Icon(
                      Icons.mark_email_read_outlined,
                      size: 64,
                      color: amber,
                    ),
                    const SizedBox(height: 20),
                    Text(
                      _isVerified
                          ? 'Email verified!'
                          : 'Verify your email address',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: navy,
                        fontSize: 25,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      _isVerified
                          ? 'Your KURBA account email has been verified. You can now sign in.'
                          : 'Enter the verification token from the email sent by KURBA.',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: Colors.black54,
                        fontSize: 15,
                      ),
                    ),
                    const SizedBox(height: 28),
                    if (!_isVerified) ...[
                      TextFormField(
                        controller: _tokenController,
                        enabled: !_isVerifying,
                        decoration: const InputDecoration(
                          labelText: 'Verification token',
                          hintText: 'Paste your email verification token',
                          border: OutlineInputBorder(),
                        ),
                      ),
                      const SizedBox(height: 16),
                      SizedBox(
                        height: 52,
                        child: FilledButton(
                          onPressed: _isVerifying ? null : _verifyEmail,
                          style: FilledButton.styleFrom(
                            backgroundColor: amber,
                            foregroundColor: navy,
                          ),
                          child: _isVerifying
                              ? const SizedBox(
                                  width: 22,
                                  height: 22,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                  ),
                                )
                              : const Text('Verify email'),
                        ),
                      ),
                      const SizedBox(height: 32),
                      const Divider(),
                      const SizedBox(height: 20),
                      const Text(
                        'Need another verification email?',
                        style: TextStyle(
                          color: navy,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _emailController,
                        enabled: !_isResending,
                        keyboardType: TextInputType.emailAddress,
                        autofillHints: const [AutofillHints.email],
                        decoration: const InputDecoration(
                          labelText: 'Email address',
                          border: OutlineInputBorder(),
                        ),
                      ),
                      const SizedBox(height: 12),
                      OutlinedButton(
                        onPressed:
                            _isResending ? null : _resendVerification,
                        child: _isResending
                            ? const SizedBox(
                                width: 20,
                                height: 20,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : const Text('Resend verification email'),
                      ),
                    ],
                    const SizedBox(height: 24),
                    TextButton(
                      onPressed: () => context.go('/login'),
                      child: const Text('Back to login'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}