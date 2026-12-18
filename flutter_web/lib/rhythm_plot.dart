import 'dart:math' as math;

import 'package:flutter/widgets.dart';

class PlotData {
  const PlotData({
    required this.current,
    required this.previous,
    required this.days,
    required this.compact,
    required this.accent,
    required this.muted,
    required this.grid,
  });

  final List<num> current;
  final List<num> previous;
  final int days;
  final bool compact;
  final Color accent;
  final Color muted;
  final Color grid;

  factory PlotData.fromJson(Map<String, dynamic> data) => PlotData(
    current: (data['current'] as List).whereType<num>().toList(),
    previous: (data['previous'] as List).whereType<num>().toList(),
    days: data['days'] as int,
    compact: data['compact'] as bool,
    accent: Color(data['accent'] as int),
    muted: Color(data['muted'] as int),
    grid: Color(data['grid'] as int),
  );

  Offset point(int index, num value, Size size) {
    const padding = 4.0;
    final width = math.max(0.0, size.width - 2 * padding);
    final height = math.max(0.0, size.height - 2 * padding);
    return Offset(
      padding + width * index / math.max(days, 1),
      padding + height * (1 - value.clamp(0, 100) / 100),
    );
  }
}

class RhythmPainter extends CustomPainter {
  const RhythmPainter(this.data);
  final PlotData data;

  @override
  void paint(Canvas canvas, Size size) {
    if (size.width < 8 || size.height < 8) return;
    if (!data.compact) {
      for (final value in [0, 50, 100]) {
        final y = data.point(0, value, size).dy;
        canvas.drawLine(
          Offset(4, y),
          Offset(size.width - 4, y),
          Paint()
            ..color = data.grid
            ..strokeWidth = 1,
        );
      }
    }
    void draw(List<num> values, Paint paint, {bool dashed = false}) {
      if (values.isEmpty) return;
      final start = data.point(0, values.first, size);
      final path = Path()..moveTo(start.dx, start.dy);
      for (var i = 1; i < values.length; i++) {
        final point = data.point(i, values[i], size);
        path.lineTo(point.dx, point.dy);
      }
      if (!dashed) {
        canvas.drawPath(path, paint);
        return;
      }
      for (final contour in path.computeMetrics()) {
        for (var distance = 0.0; distance < contour.length; distance += 8) {
          canvas.drawPath(
            contour.extractPath(
              distance,
              math.min(distance + 4, contour.length),
            ),
            paint,
          );
        }
      }
    }

    draw(
      data.previous,
      Paint()
        ..color = data.muted
        ..strokeWidth = 1.5
        ..style = PaintingStyle.stroke,
      dashed: true,
    );
    draw(
      data.current,
      Paint()
        ..color = data.accent
        ..strokeWidth = 2.5
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );
  }

  @override
  bool shouldRepaint(RhythmPainter oldDelegate) => oldDelegate.data != data;
}
