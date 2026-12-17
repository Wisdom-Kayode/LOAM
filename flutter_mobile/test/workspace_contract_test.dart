import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:loam_mobile/workspace.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

void main() {
  test(
    'retries a conflicted write and preserves a concurrent web edit',
    () async {
      const owner = '9c500424-1dda-4c65-b2dd-16364b38b112';
      final now = DateTime.now();
      final user = {
        'id': owner,
        'aud': 'authenticated',
        'email': 'isolated@example.invalid',
        'created_at': now.toIso8601String(),
        'app_metadata': {},
        'user_metadata': {},
      };
      final encoded = base64Url
          .encode(
            utf8.encode(
              jsonEncode({
                'sub': owner,
                'exp':
                    now.add(const Duration(hours: 1)).millisecondsSinceEpoch ~/
                    1000,
              }),
            ),
          )
          .replaceAll('=', '');
      final profile = {
        'name': 'Demo',
        'weeklyGoal': 3,
        'futurePreference': true,
      };
      var revision = 5;
      final writes = <Json>[];
      final client = SupabaseClient(
        'https://unit.example.invalid',
        'public-test-key',
        httpClient: MockClient((request) async {
          http.Response json(Object value) => http.Response(
            jsonEncode(value),
            200,
            request: request,
            headers: {'content-type': 'application/json'},
          );
          if (request.url.path.endsWith('/token')) {
            return json({
              'access_token': 'e30.$encoded.test',
              'refresh_token': 'test',
              'expires_in': 3600,
              'token_type': 'bearer',
              'user': user,
            });
          }
          expect(request.url.path, '/rest/v1/loam_workspaces');
          expect(request.url.queryParameters['owner_id'], 'eq.$owner');
          if (request.method == 'GET') {
            return json([
              {
                'revision': revision,
                'payload': {
                  'version': 1,
                  'profile': profile,
                  'drafts': {'ai-composer': 'Draft'},
                  'chat_sessions': [],
                  'ideas': [
                    {
                      'id': 'idea',
                      'title': 'My idea',
                      'status': 'seed',
                      'scheduledFor': '2026-12-18',
                      'tags': ['original'],
                      if (revision == 6) 'note': 'Web edit made while saving',
                    },
                  ],
                },
              },
            ]);
          }
          expect(request.method, 'PATCH');
          expect(request.url.queryParameters['revision'], 'eq.$revision');
          final write = jsonDecode(request.body) as Json;
          writes.add(write);
          if (revision++ == 5) return json([]);
          return json([
            {'revision': revision},
          ]);
        }),
      );
      addTearDown(client.dispose);
      final auth = await client.auth.signInWithPassword(
        email: 'isolated@example.invalid',
        password: 'test',
      );
      final api = WorkspaceApi(client, auth.user!);
      final saved = await api.saveIdea(
        'idea',
        {'scheduledFor': '2026-12-20'},
        original: {'id': 'idea', 'scheduledFor': '2026-12-18'},
      );
      expect(writes, hasLength(2));
      expect(saved.ideas.single['note'], 'Web edit made while saving');
      expect(saved.ideas.single['scheduledFor'], '2026-12-20');
      expect(saved.profile['futurePreference'], true);
      expect(saved.payload['drafts'], {'ai-composer': 'Draft'});
    },
  );
}
