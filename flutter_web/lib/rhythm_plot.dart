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
    const side = 8.0;
    const padding = 4.0;
    final width = math.max(0.0, size.width - 2 * side);
    final height = math.max(0.0, size.height - 2 * padding);
    return Offset(
      side + width * index / math.max(days, 1),
      padding + height * (1 - value.clamp(0, 100) / 100),
    );
  }
}

class RhythmPainter extends CustomPainter {
  const RhythmPainter(this.data);
  final PlotData data;

  @override
  void paint(Canvas canvas, Size size) {
    if (size.width < 16 || size.height < 8) return;
    if (!data.compact) {
      for (final value in [0, 25, 50, 75, 100]) {
        final y = data.point(0, value, size).dy;
        canvas.drawLine(
          Offset(8, y),
          Offset(size.width - 8, y),
          Paint()
            ..color = data.grid
            ..strokeWidth = 1,
        );
      }
    }
    Path line(List<num> values) {
      final path = Path();
      for (var i = 0; i < values.length; i++) {
        final point = data.point(i, values[i], size);
        if (i == 0) {
          path.moveTo(point.dx, point.dy);
        } else {
          path.lineTo(point.dx, point.dy);
        }
      }
      return path;
    }

    final current = line(data.current);
    if (data.current.length > 1) {
      final floor = data.point(0, 0, size);
      final tail = data.point(data.current.length - 1, data.current.last, size);
      final area = Path.from(current)
        ..lineTo(tail.dx, floor.dy)
        ..lineTo(floor.dx, floor.dy)
        ..close();
      final fill = LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [
          data.accent.withValues(alpha: .23),
          data.accent.withValues(alpha: .04),
        ],
      );
      canvas.drawPath(
        area,
        Paint()
          ..shader = fill.createShader(
            Rect.fromLTRB(0, 4, size.width, floor.dy),
          ),
      );
    }

    void drawPrevious() {
      final path = line(data.previous);
      final paint = Paint()
        ..color = data.muted
        ..strokeWidth = 1.5
        ..style = PaintingStyle.stroke;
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

    drawPrevious();
    canvas.drawPath(
      current,
      Paint()
        ..color = data.accent
        ..strokeWidth = 2
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );
    if (!data.compact && data.current.isNotEmpty) {
      final tail = data.point(data.current.length - 1, data.current.last, size);
      canvas.drawCircle(tail, 3, Paint()..color = data.accent);
    }
  }

  @override
  bool shouldRepaint(RhythmPainter oldDelegate) => oldDelegate.data != data;
}
