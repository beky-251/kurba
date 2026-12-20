import 'package:flutter_test/flutter_test.dart';
import 'package:kurba/main.dart';

void main() {
  testWidgets('KURBA launches with all five navigation destinations',
      (WidgetTester tester) async {
    await tester.pumpWidget(const MyApp());

    expect(find.text('Home'), findsOneWidget);
    expect(find.text('History'), findsOneWidget);
    expect(find.text('Scan'), findsOneWidget);
    expect(find.text('Reports'), findsOneWidget);
    expect(find.text('Profile'), findsOneWidget);
  });

  testWidgets('Navigation opens History and Scan',
      (WidgetTester tester) async {
    await tester.pumpWidget(const MyApp());

    await tester.tap(find.text('History'));
    await tester.pumpAndSettle();

    expect(appRouter.routeInformationProvider.value.uri.path, '/history');

    await tester.tap(find.text('Scan'));
    await tester.pumpAndSettle();

    expect(appRouter.routeInformationProvider.value.uri.path, '/scan');
  });
}