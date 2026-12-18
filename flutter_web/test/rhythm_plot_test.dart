import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:loam_flutter_web/rhythm_plot.dart';

void main() {
  test('maps the same normalized score across different screen widths', () {
    final plot = PlotData.fromJson({
      'current': [0, 50, 100],
      'previous': [0],
      'days': 30,
      'compact': false,
      'accent': 0xff205841,
      'muted': 0xff46576e,
      'grid': 0xffced9e5,
    });
    final small = plot.point(15, 50, const Size(300, 132));
    final large = plot.point(15, 50, const Size(600, 132));
    expect(small, const Offset(150, 66));
    expect(large, const Offset(300, 66));
    expect(plot.point(30, 100, const Size(300, 132)), const Offset(296, 4));
  });
}
