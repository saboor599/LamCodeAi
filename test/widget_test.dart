import 'package:flutter_test/flutter_test.dart';

import 'package:lamcode/main.dart';

void main() {
  testWidgets('app opens on the login screen', (WidgetTester tester) async {
    await tester.pumpWidget(const LamCode());
    await tester.pump();

    expect(find.text('lamcode'), findsOneWidget);
    expect(find.text('log in'), findsOneWidget);
    expect(find.text('sign up'), findsOneWidget);
  });
}
