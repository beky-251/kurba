import 'dart:async';

import 'package:dio/dio.dart';
import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';
import 'package:kurba/features/auth/presentation/register_page.dart';
import 'package:kurba/features/auth/presentation/login_page.dart';
import 'package:kurba/features/auth/presentation/verify_email_page.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kurba/features/auth/providers/auth_provider.dart';
import 'package:kurba/main.dart';

class _TestAuthController extends AuthController {
  @override
  Future<AuthSession?> build() async {
    return const AuthSession(
      accessToken: 'test-access-token',
      user: {
        'id': 'test-user',
        'email': 'test@kurba.local',
        'firstName': 'Test',
        'lastName': 'User',
        'platformRole': 'USER',
      },
    );
  }
}


class _PendingLoginController extends AuthController {
  final Completer<void> completion = Completer<void>();
  int loginCalls = 0;
  String? submittedEmail;

  @override
  Future<AuthSession?> build() async => null;

  @override
  Future<void> login({
    required String email,
    required String password,
  }) async {
    loginCalls++;
    submittedEmail = email;
    await completion.future;
  }
}
class _FailingLoginController extends AuthController {
  _FailingLoginController(this.failure);

  final Object failure;

  @override
  Future<AuthSession?> build() async => null;

  @override
  Future<void> login({
    required String email,
    required String password,
  }) async {
    throw failure;
  }
}
Widget createTestApp() {
  return ProviderScope(
    overrides: [
      authProvider.overrideWith(_TestAuthController.new),
    ],
    child: const MyApp(),
  );
}

GoRouter createRegistrationTestRouter() {
  return GoRouter(
    initialLocation: '/register',
    routes: [
      GoRoute(
        path: '/register',
        builder: (context, state) => const RegisterPage(),
      ),
      GoRoute(
        path: '/login',
        builder: (context, state) => const Scaffold(
          body: Text('Login destination'),
        ),
      ),
    ],
  );
}

Future<void> pumpRegistrationTestPage(
  WidgetTester tester,
  GoRouter router,
) async {
  await tester.pumpWidget(
    ProviderScope(
      child: MaterialApp.router(routerConfig: router),
    ),
  );
  await tester.pumpAndSettle();
}
void main() {
  testWidgets('KURBA launches with all five navigation destinations',
      (WidgetTester tester) async {
    await tester.pumpWidget(createTestApp());
    await tester.pumpAndSettle();

    expect(find.text('Home'), findsOneWidget);
    expect(find.text('History'), findsOneWidget);
    expect(find.text('Scan'), findsOneWidget);
    expect(find.text('Reports'), findsOneWidget);
    expect(find.text('Profile'), findsOneWidget);
  });

  testWidgets('Navigation opens History and Scan',
      (WidgetTester tester) async {
    await tester.pumpWidget(createTestApp());
    await tester.pumpAndSettle();

    await tester.tap(find.text('History'));
    await tester.pumpAndSettle();

    expect(appRouter.routeInformationProvider.value.uri.path, '/history');

    await tester.tap(find.text('Scan'));
    await tester.pumpAndSettle();

    expect(appRouter.routeInformationProvider.value.uri.path, '/scan');
  });

  testWidgets('Registration form validates required fields',
      (WidgetTester tester) async {
    final router = GoRouter(
      initialLocation: '/register',
      routes: [
        GoRoute(
          path: '/register',
          builder: (context, state) => const RegisterPage(),
        ),
        GoRoute(
          path: '/login',
          builder: (context, state) => const Scaffold(
            body: Text('Login destination'),
          ),
        ),
      ],
    );

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp.router(routerConfig: router),
      ),
    );

    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Create account'));
    await tester.tap(find.text('Create account'));
    await tester.pumpAndSettle();

    expect(find.text('Enter your first name.'), findsOneWidget);
    expect(find.text('Enter your last name.'), findsOneWidget);
    expect(find.text('Enter a valid email address.'), findsOneWidget);
    expect(find.text('Enter a password.'), findsOneWidget);
    expect(find.text('Confirm your password.'), findsOneWidget);

    router.dispose();
  });

  testWidgets('Registration rejects an invalid email address',
      (WidgetTester tester) async {
    final router = createRegistrationTestRouter();
    await pumpRegistrationTestPage(tester, router);

    await tester.enterText(find.byType(TextFormField).at(0), 'Aster');
    await tester.enterText(find.byType(TextFormField).at(1), 'Bekele');
    await tester.enterText(find.byType(TextFormField).at(2), 'invalid-email');
    await tester.enterText(find.byType(TextFormField).at(3), 'ValidPassword123');
    await tester.enterText(find.byType(TextFormField).at(4), 'ValidPassword123');

    await tester.ensureVisible(find.text('Create account'));
    await tester.tap(find.text('Create account'));
    await tester.pumpAndSettle();

    expect(find.text('Enter a valid email address.'), findsOneWidget);

    router.dispose();
  });

  testWidgets('Registration rejects passwords shorter than 12 characters',
      (WidgetTester tester) async {
    final router = createRegistrationTestRouter();
    await pumpRegistrationTestPage(tester, router);

    await tester.enterText(find.byType(TextFormField).at(0), 'Aster');
    await tester.enterText(find.byType(TextFormField).at(1), 'Bekele');
    await tester.enterText(find.byType(TextFormField).at(2), 'aster@example.com');
    await tester.enterText(find.byType(TextFormField).at(3), 'ShortPass1');
    await tester.enterText(find.byType(TextFormField).at(4), 'ShortPass1');

    await tester.ensureVisible(find.text('Create account'));
    await tester.tap(find.text('Create account'));
    await tester.pumpAndSettle();

    expect(
      find.text('Password must be at least 12 characters.'),
      findsOneWidget,
    );

    router.dispose();
  });

  testWidgets('Registration rejects passwords that do not match',
      (WidgetTester tester) async {
    final router = createRegistrationTestRouter();
    await pumpRegistrationTestPage(tester, router);

    await tester.enterText(find.byType(TextFormField).at(0), 'Aster');
    await tester.enterText(find.byType(TextFormField).at(1), 'Bekele');
    await tester.enterText(find.byType(TextFormField).at(2), 'aster@example.com');
    await tester.enterText(find.byType(TextFormField).at(3), 'ValidPassword123');
    await tester.enterText(find.byType(TextFormField).at(4), 'DifferentPassword123');

    await tester.ensureVisible(find.text('Create account'));
    await tester.tap(find.text('Create account'));
    await tester.pumpAndSettle();

    expect(find.text('Passwords do not match.'), findsOneWidget);

    router.dispose();
  });
  testWidgets('Registration page can navigate back to login',
      (WidgetTester tester) async {
    final router = GoRouter(
      initialLocation: '/register',
      routes: [
        GoRoute(
          path: '/register',
          builder: (context, state) => const RegisterPage(),
        ),
        GoRoute(
          path: '/login',
          builder: (context, state) => const Scaffold(
            body: Text('Login destination'),
          ),
        ),
      ],
    );

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp.router(routerConfig: router),
      ),
    );

    await tester.pumpAndSettle();
    await tester.ensureVisible(
      find.text('Already have an account? Sign in'),
    );
    await tester.tap(find.text('Already have an account? Sign in'));
    await tester.pumpAndSettle();

    expect(find.text('Login destination'), findsOneWidget);
    expect(router.routeInformationProvider.value.uri.path, '/login');

    router.dispose();
  });
  testWidgets('Email verification screen opens successfully',
      (WidgetTester tester) async {
    final router = GoRouter(
      initialLocation: '/verify-email',
      routes: [
        GoRoute(
          path: '/verify-email',
          builder: (context, state) => VerifyEmailPage(
            initialToken: state.uri.queryParameters['token'],
          ),
        ),
      ],
    );

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp.router(routerConfig: router),
      ),
    );

    await tester.pumpAndSettle();

    expect(find.text('Email verification'), findsOneWidget);
    expect(find.text('Verify email'), findsOneWidget);

    router.dispose();
  });

  testWidgets('Email verification route receives its token query parameter',
      (WidgetTester tester) async {
    const token = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopq';

    final router = GoRouter(
      initialLocation: '/verify-email?token=$token',
      routes: [
        GoRoute(
          path: '/verify-email',
          builder: (context, state) => VerifyEmailPage(
            initialToken: state.uri.queryParameters['token'],
          ),
        ),
      ],
    );

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp.router(routerConfig: router),
      ),
    );

    await tester.pumpAndSettle();

    final tokenField = tester.widget<TextFormField>(
      find.byType(TextFormField).first,
    );

    expect(tokenField.controller?.text, token);

    router.dispose();
  });

  testWidgets('Login prevents duplicate submissions and normalizes email',
      (WidgetTester tester) async {
    final controller = _PendingLoginController();

    final router = GoRouter(
      initialLocation: '/login',
      routes: [
        GoRoute(
          path: '/login',
          builder: (context, state) => const LoginPage(),
        ),
      ],
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authProvider.overrideWith(() => controller),
        ],
        child: MaterialApp.router(routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();

    await tester.enterText(
      find.byType(TextFormField).first,
      '  USER@Example.COM  ',
    );
    await tester.enterText(
      find.byType(TextFormField).last,
      'ValidPassword123',
    );

    await tester.ensureVisible(find.text('Sign in'));
    await tester.tap(find.text('Sign in'));
    await tester.pump();

    expect(controller.loginCalls, 1);
    expect(controller.submittedEmail, 'user@example.com');

    await tester.tap(find.byType(TextFormField).last);
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pump();

    expect(controller.loginCalls, 1);

    controller.completion.complete();
    await tester.pumpAndSettle();

    router.dispose();
  });

  testWidgets('Login displays appropriate messages for failures',
      (WidgetTester tester) async {
    final request = RequestOptions(path: '/auth/login');

    final scenarios = <(Object, String)>[
      (
        DioException(
          requestOptions: request,
          response: Response(
            requestOptions: request,
            statusCode: 401,
            data: {'message': 'Invalid credentials'},
          ),
        ),
        'Invalid email or password.',
      ),
      (
        DioException(
          requestOptions: request,
          response: Response(
            requestOptions: request,
            statusCode: 401,
            data: {'message': 'Please verify your email first'},
          ),
        ),
        'Please verify your email address before logging in.',
      ),
      (
        DioException(
          requestOptions: request,
          response: Response(
            requestOptions: request,
            statusCode: 429,
          ),
        ),
        'Too many login attempts. Please wait and try again.',
      ),
      (
        DioException(
          requestOptions: request,
          response: Response(
            requestOptions: request,
            statusCode: 500,
          ),
        ),
        'The server is temporarily unavailable. Please try again later.',
      ),
      (
        DioException(
          requestOptions: request,
          type: DioExceptionType.connectionError,
        ),
        'Unable to connect. Check your internet connection.',
      ),
      (
        StateError('Unexpected test failure'),
        'Login failed. Please try again.',
      ),
    ];

    for (final scenario in scenarios) {
      final controller = _FailingLoginController(scenario.$1);

      final router = GoRouter(
        initialLocation: '/login',
        routes: [
          GoRoute(
            path: '/login',
            builder: (context, state) => const LoginPage(),
          ),
        ],
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authProvider.overrideWith(() => controller),
          ],
          child: MaterialApp.router(routerConfig: router),
        ),
      );

      await tester.pumpAndSettle();

      await tester.enterText(
        find.byType(TextFormField).first,
        'user@example.com',
      );
      await tester.enterText(
        find.byType(TextFormField).last,
        'ValidPassword123',
      );

      await tester.ensureVisible(find.text('Sign in'));
      await tester.tap(find.text('Sign in'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.text(scenario.$2), findsOneWidget);

      router.dispose();
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pumpAndSettle();
    }
  });
}