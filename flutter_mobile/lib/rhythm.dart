import 'dart:math' as math;
import 'workspace.dart';

class MonthlySeries {
  const MonthlySeries(this.start, this.length, this.history, this.values);
  final DateTime start;
  final int length;
  final bool history;
  final List<int> values;
  int get score => values.last;
}

class Rhythm {
  const Rhythm(
    this.current,
    this.previous,
    this.weeklyPosts,
    this.weeklyGoal,
    this.streak,
  );
  final MonthlySeries current;
  final MonthlySeries previous;
  final int weeklyPosts;
  final int weeklyGoal;
  final int streak;

  factory Rhythm.from(Workspace workspace, DateTime now) {
    final today = dayKey(now);
    final firstWeek = monday(now);
    final currentWeek = dayKey(firstWeek);
    final profile = workspace.profile;
    final goal = profile['weeklyGoal'] as int? ?? 3;
    final goals = <String, dynamic>{
      ...?profile['goalHistory'] as Map<String, dynamic>?,
      currentWeek: goal,
    };
    final locks = profile['monthlyGoalLocks'] as Map? ?? {};
    final changes =
        goals.keys.where((key) => goals[key] is int && goals[key] > 0).toList()
          ..sort((left, right) => right.compareTo(left));
    int goalAt(String week) {
      for (final change in changes) {
        if (change.compareTo(week) <= 0) return goals[change] as int;
      }
      return 0;
    }

    final posts = <String, List<String>>{};
    final activity = <String>{};
    for (final idea in workspace.ideas) {
      if (idea['isDeleted'] == true) continue;
      final work = idea['rhythmWork'];
      if (work is Map && work['days'] is List)
        activity.addAll((work['days'] as List).whereType<String>());
      final day = idea['postedAt'];
      if (idea['status'] != 'posted' ||
          day is! String ||
          day.compareTo(today) > 0)
        continue;
      final date = DateTime.tryParse('${day}T12:00:00');
      if (date == null || dayKey(date) != day) continue;
      (posts[dayKey(monday(date))] ??= []).add(day);
    }

    DateTime month(int offset) => DateTime(now.year, now.month + offset, 1, 12);
    MonthlySeries series(int offset) {
      final start = month(offset);
      final length = DateTime(start.year, start.month + 1, 0).day;
      final weeks = <String, List<String>>{};
      DateTime inMonth(int day) => DateTime(start.year, start.month, day, 12);
      for (var index = 1; index <= length; index++) {
        final date = inMonth(index);
        (weeks[dayKey(monday(date))] ??= []).add(dayKey(date));
      }
      final values = <int>[0];
      for (var index = 1; index <= (offset == 0 ? now.day : length); index++) {
        final day = dayKey(inMonth(index));
        var score = 0.0;
        for (final entry in weeks.entries) {
          final dates = entry.value;
          final weeklyGoal = locks[entry.key] as int? ?? goalAt(entry.key);
          final weight = dates.length / length;
          final published = (posts[entry.key] ?? []).where(
            (date) => date.compareTo(day) <= 0,
          );
          if (weeklyGoal > 0 &&
              published.length >= weeklyGoal &&
              published.any(dates.contains)) {
            score += 75 * weight;
          }
          final daysWorked = dates
              .where(
                (date) => date.compareTo(day) <= 0 && activity.contains(date),
              )
              .length;
          score +=
              25 *
              weight *
              math.min(1, daysWorked / (dates.length * 3 / 7).ceil());
        }
        values.add((score + 1e-9).floor());
      }
      final end = dayKey(month(offset + 1));
      final history = weeks.entries.any(
        (entry) =>
            entry.value.any(activity.contains) ||
            (posts[entry.key]?.any(entry.value.contains) ?? false) ||
            changes.any(
              (day) =>
                  day.compareTo(entry.key) <= 0 &&
                  day.compareTo(end) < 0 &&
                  (offset == 0 || day != currentWeek),
            ),
      );
      return MonthlySeries(start, length, history, values);
    }

    bool met(int weeksAgo) {
      final week = dayKey(
        DateTime(
          firstWeek.year,
          firstWeek.month,
          firstWeek.day - 7 * weeksAgo,
          12,
        ),
      );
      final threshold = goalAt(week);
      return threshold > 0 && (posts[week]?.length ?? 0) >= threshold;
    }

    var streak = 0;
    final start = met(0) ? 0 : 1;
    while (met(start + streak)) {
      streak++;
    }
    return Rhythm(
      series(0),
      series(-1),
      posts[currentWeek]?.length ?? 0,
      goal,
      streak,
    );
  }
}

// Keep the web-compatible fingerprint and once-per-day journal for new capture.
Json newIdeaWork(String title, String note, String day) {
  final words = RegExp(r'[\p{L}\p{N}]+', unicode: true);
  String normalize(String text) => words
      .allMatches(text.toLowerCase())
      .map((match) => match.group(0)!)
      .join(' ');
  var hash = 2166136261;
  for (final character in [
    normalize(title),
    normalize(note),
    '',
    '',
    '',
    '',
  ].join('|').runes) {
    hash = ((hash ^ character) * 16777619) & 0xffffffff;
  }
  return {
    'days': [day],
    'signatures': [hash.toRadixString(36)],
    'stage': 0,
  };
}
