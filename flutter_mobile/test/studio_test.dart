import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:loam_mobile/main.dart';

void main() {
  testWidgets('capture opens the Idea Bank with the new idea', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(const LoamPreview());
    await tester.tap(find.text('New idea'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, 'A demo idea');
    await tester.tap(find.text('Save to preview'));
    await tester.pumpAndSettle();
    expect(find.text('A demo idea'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('System uses the same dark theme as explicit Dark', (
    tester,
  ) async {
    final dispatcher = tester.binding.platformDispatcher;
    dispatcher.platformBrightnessTestValue = Brightness.dark;
    addTearDown(dispatcher.clearPlatformBrightnessTestValue);
    await tester.pumpWidget(const LoamPreview());
    Brightness brightness() =>
        Theme.of(tester.element(find.text('Today').first)).brightness;
    expect(brightness(), Brightness.dark);
    await tester.tap(find.byTooltip('Appearance'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Light'));
    await tester.pumpAndSettle();
    expect(brightness(), Brightness.light);
    await tester.tap(find.byTooltip('Appearance'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('System'));
    await tester.pumpAndSettle();
    expect(brightness(), Brightness.dark);
  });
}
