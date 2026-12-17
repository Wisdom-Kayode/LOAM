import 'dart:math' as math;
import 'package:supabase_flutter/supabase_flutter.dart';

typedef Json = Map<String, dynamic>;

String dayKey(DateTime value) =>
    '${value.year}-${value.month.toString().padLeft(2, '0')}-${value.day.toString().padLeft(2, '0')}';
DateTime monday(DateTime value) =>
    DateTime(value.year, value.month, value.day - value.weekday + 1, 12);

String newId() {
  final random = math.Random.secure();
  return List.generate(
    16,
    (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0'),
  ).join();
}

class Workspace {
  const Workspace(this.payload, this.revision);
  final Json payload;
  final int? revision;

  Json get profile => Map<String, dynamic>.from(payload['profile'] as Map);
  List<Json> get ideas => _records('ideas');
  List<Json> get sessions => _records('chat_sessions');
  List<Json> _records(String key) => (payload[key] as List)
      .map((item) => Map<String, dynamic>.from(item as Map))
      .toList();

  static Workspace empty(User user) => Workspace({
    'version': 1,
    'profile': {
      'name':
          user.userMetadata?['display_name'] ??
          user.userMetadata?['full_name'] ??
          '',
      'handle': '',
      'weeklyGoal': 3,
      'dark': false,
      'accent': 'sage',
      'goalHistory': {dayKey(monday(DateTime.now())): 3},
      'freezeCredits': 0,
      'totalFreezes': 0,
      'morningNudge': true,
      'resurfaceSeeds': true,
    },
    'ideas': <Json>[],
    'chat_sessions': <Json>[],
    'drafts': <String, String>{},
  }, null);
}

class WorkspaceConflict implements Exception {
  const WorkspaceConflict();
}

class WorkspaceApi {
  WorkspaceApi(this.client, this.user);
  final SupabaseClient client;
  final User user;

  void _verifyOwner() {
    if (client.auth.currentUser?.id != user.id) throw const WorkspaceConflict();
  }

  Future<Workspace> load() async {
    _verifyOwner();
    final row = await client
        .from('loam_workspaces')
        .select('revision,payload')
        .eq('owner_id', user.id)
        .maybeSingle()
        .timeout(const Duration(seconds: 15));
    _verifyOwner();
    if (row == null) return Workspace.empty(user);
    final payload = Map<String, dynamic>.from(row['payload'] as Map);
    if (payload['version'] != 1)
      throw const FormatException('Unsupported workspace version');
    return Workspace(payload, row['revision'] as int);
  }

  // Replay a field-level operation against the newest revision. Unknown fields
  // and unrelated writes from the web client remain in the account snapshot.
  Future<Workspace> update(Json Function(Workspace) change) async {
    for (var attempt = 0; attempt < 4; attempt++) {
      final latest = await load();
      final payload = change(latest);
      _verifyOwner();
      try {
        final table = client.from('loam_workspaces');
        final written = latest.revision == null
            ? await table
                  .insert({'owner_id': user.id, 'payload': payload})
                  .select('revision')
                  .single()
                  .timeout(const Duration(seconds: 20))
            : await table
                  .update({
                    'payload': payload,
                    'revision': latest.revision! + 1,
                  })
                  .eq('owner_id', user.id)
                  .eq('revision', latest.revision!)
                  .select('revision')
                  .timeout(const Duration(seconds: 20))
                  .then((rows) => rows.isEmpty ? null : rows.single);
        _verifyOwner();
        if (written != null)
          return Workspace(payload, written['revision'] as int);
      } on PostgrestException catch (error) {
        if (error.code != '23505' || latest.revision != null) rethrow;
      }
    }
    throw const WorkspaceConflict();
  }

  Future<Workspace> saveIdea(String id, Json fields, {Json? original}) =>
      update((latest) {
        final ideas = latest.ideas;
        final index = ideas.indexWhere((idea) => idea['id'] == id);
        if (original != null && index < 0) throw const WorkspaceConflict();
        if (original == null && index >= 0) return latest.payload;
        if (index < 0) {
          ideas.insert(0, {
            'id': id,
            'title': 'Untitled idea',
            'note': '',
            'tags': <String>[],
            'status': 'seed',
            'createdAt': dayKey(DateTime.now()),
            ...fields,
          });
        } else {
          final current = ideas[index];
          if (current['isDeleted'] == true) throw const WorkspaceConflict();
          if (original != null &&
              fields.entries.any(
                (field) =>
                    current[field.key] != original[field.key] &&
                    current[field.key] != field.value,
              )) {
            throw const WorkspaceConflict();
          }
          ideas[index] = {...current, ...fields};
        }
        return {...latest.payload, 'ideas': ideas};
      });

  Future<String> askPadi(String prompt) async {
    _verifyOwner();
    final result = await client.functions
        .invoke('ai-chat', body: {'feature': 'brainstorm', 'input': prompt})
        .timeout(const Duration(seconds: 40));
    _verifyOwner();
    final data = result.data;
    if (data is! Map ||
        data['text'] is! String ||
        (data['text'] as String).isEmpty) {
      throw const FormatException('No assistant response');
    }
    return data['text'] as String;
  }

  Future<Workspace> saveChat(
    String thread,
    String id,
    String prompt,
    String response,
  ) => update((latest) {
    final sessions = latest.sessions;
    final index = sessions.indexWhere((item) => item['id'] == thread);
    final session = index < 0 ? null : sessions[index];
    final history = (session?['messages'] as List?) ?? [];
    if (history.whereType<Map>().any((message) => message['id'] == '$id-user'))
      return latest.payload;
    final timestamp = DateTime.now().toUtc().toIso8601String();
    final next = <String, dynamic>{
      'id': thread,
      'title': String.fromCharCodes(prompt.runes.take(72)),
      'createdAt': timestamp,
      ...?session,
      'updatedAt': timestamp,
      'messages': [
        ...history,
        {
          'id': '$id-user',
          'sender': 'user',
          'text': prompt,
          'timestamp': timestamp,
        },
        {
          'id': '$id-padi',
          'sender': 'claude',
          'text': response,
          'timestamp': timestamp,
        },
      ],
    };
    if (index < 0) {
      sessions.insert(0, next);
    } else {
      sessions[index] = next;
    }
    return {...latest.payload, 'chat_sessions': sessions};
  });
}
