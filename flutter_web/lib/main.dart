import 'dart:convert';
import 'dart:js_interop';
import 'dart:ui' as ui;
import 'dart:ui_web' as ui_web;

import 'package:flutter/widgets.dart';

import 'rhythm_plot.dart';

@JS('loamFlutterChartUpdate')
external set updateChart(JSFunction callback);

@JS('loamFlutterChartPainted')
external void chartPainted(JSNumber viewId);

void main() {
  runWidget(const ChartViews());
}

class ChartViews extends StatefulWidget {
  const ChartViews({super.key});

  @override
  State<ChartViews> createState() => _ChartViewsState();
}

class _ChartViewsState extends State<ChartViews> with WidgetsBindingObserver {
  final _charts = <int, PlotData>{};
  final _reported = <int>{};
  final _views = <int, ui.FlutterView>{};

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    updateChart = ((JSNumber id, JSString payload) {
      if (!_views.containsKey(id.toDartInt)) return;
      setState(() {
        _charts[id.toDartInt] = PlotData.fromJson(
          jsonDecode(payload.toDart) as Map<String, dynamic>,
        );
      });
    }).toJS;
    _syncViews();
  }

  void _syncViews() {
    final active = WidgetsBinding.instance.platformDispatcher.views;
    _views
      ..clear()
      ..addEntries(active.map((view) => MapEntry(view.viewId, view)));
    _charts.removeWhere((id, _) => !_views.containsKey(id));
    _reported.removeWhere((id) => !_views.containsKey(id));
    for (final id in _views.keys) {
      final initial = ui_web.views.getInitialData(id) as JSString?;
      if (!_charts.containsKey(id) && initial != null) {
        _charts[id] = PlotData.fromJson(
          jsonDecode(initial.toDart) as Map<String, dynamic>,
        );
      }
    }
  }

  @override
  void didChangeMetrics() => setState(_syncViews);

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ViewCollection(
    views: [
      for (final entry in _views.entries)
        View(
          key: ValueKey(entry.key),
          view: entry.value,
          child: LayoutBuilder(
            builder: (context, constraints) {
              final data = _charts[entry.key];
              if (data == null ||
                  constraints.maxWidth <= 0 ||
                  constraints.maxHeight <= 0) {
                return const SizedBox.shrink();
              }
              if (_reported.add(entry.key)) {
                WidgetsBinding.instance.addPostFrameCallback((_) {
                  if (_views.containsKey(entry.key))
                    chartPainted(entry.key.toJS);
                });
              }
              return CustomPaint(
                painter: RhythmPainter(data),
                child: const SizedBox.expand(),
              );
            },
          ),
        ),
    ],
  );
}
