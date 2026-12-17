import 'package:flutter_test/flutter_test.dart';
import 'package:loam_mobile/rhythm.dart';
import 'package:loam_mobile/workspace.dart';

Workspace fixture(List<Json> ideas) => Workspace({
  'version': 1,
  'ideas': ideas,
  'chat_sessions': <Json>[],
  'drafts': <String, String>{},
  'profile': {
    'weeklyGoal': 3,
    'goalHistory': {'2026-11-02': 3},
  },
}, 1);

void main() {
  test(
    'matches the web scoring weights and excludes future and trashed posts',
    () {
      final ideas = <Json>[
        for (var i = 0; i < 3; i++)
          {'id': 'last-$i', 'status': 'posted', 'postedAt': '2026-11-05'},
        {
          'id': 'idea',
          'status': 'seed',
          'rhythmWork': newIdeaWork('Sample', 'First notes', '2026-12-15'),
        },
        {'id': 'future', 'status': 'posted', 'postedAt': '2026-12-17'},
        {
          'id': 'trash',
          'status': 'posted',
          'postedAt': '2026-12-15',
          'isDeleted': true,
        },
      ];
      final rhythm = Rhythm.from(fixture(ideas), DateTime(2026, 12, 16, 12));
      expect(rhythm.weeklyPosts, 0);
      expect(rhythm.current.score, 1);
      expect(rhythm.previous.score, 17);
      expect(rhythm.previous.history, isTrue);
      expect(rhythm.current.values, hasLength(17));
    },
  );

  test('multiple ideas on one day earn one day of monthly work', () {
    final day = DateTime(2026, 12, 16);
    final idea = {
      'id': 'first',
      'rhythmWork': newIdeaWork('First', 'A note', '2026-12-15'),
    };
    final one = Rhythm.from(fixture([idea]), day);
    final two = Rhythm.from(
      fixture([
        idea,
        {...idea, 'id': 'second'},
      ]),
      day,
    );
    expect(one.current.values, two.current.values);
  });
}
