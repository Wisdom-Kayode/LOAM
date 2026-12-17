import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'rhythm.dart';
import 'voice.dart';
import 'workspace.dart';

class ConnectedStudio extends StatefulWidget {
  const ConnectedStudio({
    super.key,
    required this.client,
    required this.user,
    required this.onAppearance,
  });
  final SupabaseClient client;
  final User user;
  final ValueChanged<ThemeMode> onAppearance;

  @override
  State<ConnectedStudio> createState() => _ConnectedStudioState();
}

class _ConnectedStudioState extends State<ConnectedStudio>
    with WidgetsBindingObserver {
  late final WorkspaceApi _api = WorkspaceApi(widget.client, widget.user);
  Workspace? _workspace;
  Timer? _refreshTimer;
  final _prompt = TextEditingController();
  int _destination = 0;
  DateTime _date = DateTime.now();
  bool _reading = false;
  bool _writing = false;
  bool _asking = false;
  bool _foreground = true;
  String? _loadError;
  String? _notice;
  String? _activeThread;
  ({String thread, String id, String prompt, String response})? _unsavedChat;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    unawaited(_refresh());
    _refreshTimer = Timer.periodic(const Duration(seconds: 15), (_) {
      if (_foreground) unawaited(_refresh());
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    if (_foreground) unawaited(_refresh());
  }

  void _show(Workspace value) {
    if (!mounted || (value.revision ?? 0) < (_workspace?.revision ?? 0)) return;
    final theme = switch (value.profile['themeMode']) {
      'light' => ThemeMode.light,
      'dark' => ThemeMode.dark,
      'system' => ThemeMode.system,
      _ => value.profile['dark'] == true ? ThemeMode.dark : ThemeMode.light,
    };
    setState(() {
      _workspace = value;
      _loadError = null;
    });
    widget.onAppearance(theme);
  }

  Future<void> _refresh() async {
    if (_reading || _writing) return;
    _reading = true;
    try {
      _show(await _api.load());
    } catch (_) {
      if (mounted)
        setState(
          () => _loadError =
              'Couldn’t refresh your account. Reconnect and try again.',
        );
    } finally {
      _reading = false;
    }
  }

  Future<void> _write(Future<Workspace> Function() write) async {
    if (_writing) throw const WorkspaceConflict();
    setState(() {
      _writing = true;
      _notice = null;
    });
    try {
      _show(await write());
    } finally {
      if (mounted) setState(() => _writing = false);
    }
  }

  void _capture() {
    showModalBottomSheet<void>(
      context: context,
      useSafeArea: true,
      showDragHandle: true,
      isScrollControlled: true,
      isDismissible: false,
      enableDrag: false,
      builder: (context) => Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Flexible(
            child: CloudCapture(
              save: (id, fields) async {
                final day = dayKey(DateTime.now());
                final recording = fields['audioRecording'] as Map?;
                final hasText =
                    (fields['title'] != 'Untitled idea') ||
                    (fields['note'] as String).isNotEmpty;
                if (hasText || (recording?['duration'] as num? ?? 0) >= 3) {
                  fields['rhythmWork'] = newIdeaWork(
                    fields['title'] as String,
                    fields['note'] as String,
                    day,
                  );
                }
                await _write(() => _api.saveIdea(id, fields));
                if (mounted) setState(() => _destination = 1);
              },
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _schedule(Json idea) async {
    final date = await showDatePicker(
      context: context,
      initialDate:
          DateTime.tryParse(idea['scheduledFor'] as String? ?? '') ?? _date,
      firstDate: DateTime(2000),
      lastDate: DateTime(2100),
    );
    if (!mounted || date == null) return;
    try {
      await _write(
        () => _api.saveIdea(idea['id'] as String, {
          'scheduledFor': dayKey(date),
        }, original: idea),
      );
      if (mounted)
        setState(() {
          _date = date;
          _destination = 2;
        });
    } catch (_) {
      if (mounted)
        setState(
          () => _notice =
              'Couldn’t schedule that idea. Refresh if it changed on another device.',
        );
    }
  }

  Future<void> _publish(Json idea) async {
    try {
      await _write(
        () => _api.saveIdea(idea['id'] as String, {
          'status': 'posted',
          'postedAt': idea['postedAt'] ?? dayKey(DateTime.now()),
        }, original: idea),
      );
    } catch (_) {
      if (mounted)
        setState(
          () => _notice = 'Couldn’t mark this idea as published. Try again.',
        );
    }
  }

  Future<void> _ask() async {
    final input = _prompt.text.trim();
    if (_asking || input.isEmpty || _unsavedChat != null) return;
    setState(() {
      _asking = true;
      _notice = null;
    });
    try {
      final thread = _activeThread ?? newId();
      final sessions = _workspace?.sessions ?? [];
      final previous = sessions
          .where((item) => item['id'] == thread)
          .firstOrNull;
      final messages =
          (previous?['messages'] as List?)?.whereType<Map>().toList() ?? [];
      var request = input;
      if (messages.isNotEmpty && input.length < 3400) {
        final recent = messages
            .skip(math.max(0, messages.length - 4))
            .map((message) => "${message['sender']}: ${message['text']}")
            .join('\n');
        final take = math.min(recent.length, 3600 - input.length - 80);
        request =
            'Recent conversation:\n${recent.substring(recent.length - take)}\nNewest message:\n$input';
      }
      final response = await _api.askPadi(request);
      if (!mounted) return;
      setState(() {
        _activeThread = thread;
        _unsavedChat = (
          thread: thread,
          id: newId(),
          prompt: input,
          response: response,
        );
      });
      _prompt.clear();
      await _saveChat();
    } on FunctionException catch (error) {
      if (mounted)
        setState(
          () => _notice = error.status == 429
              ? 'Padi has reached a usage limit. Your message is still here.'
              : 'Padi couldn’t respond. Your message is still here.',
        );
    } catch (_) {
      if (mounted)
        setState(
          () => _notice = 'Padi couldn’t respond. Your message is still here.',
        );
    } finally {
      if (mounted) setState(() => _asking = false);
    }
  }

  Future<void> _saveChat() async {
    final reply = _unsavedChat;
    if (reply == null || _writing) return;
    try {
      await _write(
        () =>
            _api.saveChat(reply.thread, reply.id, reply.prompt, reply.response),
      );
      if (mounted) setState(() => _unsavedChat = null);
    } catch (_) {
      if (mounted)
        setState(
          () => _notice =
              'Padi replied. Save the reply again when you’re connected.',
        );
    }
  }

  Future<void> _settings() async {
    final choice = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              'Appearance',
              style: Theme.of(context).textTheme.headlineSmall,
            ),
            for (final mode in ['Light', 'Dark', 'System'])
              ListTile(
                title: Text(mode),
                onTap: () => Navigator.pop(context, mode.toLowerCase()),
              ),
            ListTile(
              title: const Text('Sign out'),
              onTap: () => Navigator.pop(context, 'signout'),
            ),
          ],
        ),
      ),
    );
    if (!mounted || choice == null) return;
    try {
      if (choice == 'signout') {
        if (_unsavedChat != null ||
            _prompt.text.trim().isNotEmpty ||
            _writing ||
            _asking) {
          setState(
            () => _notice =
                'Finish saving your Padi conversation before signing out.',
          );
          return;
        }
        await widget.client.auth.signOut(scope: SignOutScope.local);
      } else {
        await _write(
          () => _api.update(
            (latest) => {
              ...latest.payload,
              'profile': {
                ...latest.profile,
                'themeMode': choice,
                'dark': choice == 'system'
                    ? latest.profile['dark']
                    : choice == 'dark',
              },
            },
          ),
        );
      }
    } catch (_) {
      if (mounted)
        setState(() => _notice = 'Couldn’t update your account. Try again.');
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _refreshTimer?.cancel();
    _prompt.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final workspace = _workspace;
    return DecoratedBox(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topRight,
          end: Alignment.bottomLeft,
          colors: dark
              ? const [Color(0xff15352e), Color(0xff111b25)]
              : const [Color(0xffd4ebe5), Color(0xfff4f7ff), Color(0xffdcecf7)],
        ),
      ),
      child: Scaffold(
        appBar: AppBar(
          backgroundColor: Colors.transparent,
          surfaceTintColor: Colors.transparent,
          centerTitle: true,
          leading: IconButton(
            onPressed: workspace == null ? null : _settings,
            tooltip: 'Settings',
            icon: const Icon(Icons.tune),
          ),
          title: SvgPicture.asset(
            dark
                ? 'assets/loam-wordmark-dark.svg'
                : 'assets/loam-wordmark-light.svg',
            semanticsLabel: 'LOAM',
            width: 108,
          ),
          actions: [
            IconButton(
              onPressed: workspace == null
                  ? null
                  : () => setState(() => _destination = 4),
              tooltip: 'Open Padi',
              icon: const Icon(Icons.auto_awesome_outlined),
            ),
          ],
        ),
        body: SafeArea(
          top: false,
          bottom: false,
          child: workspace == null
              ? Center(
                  child: _loadError == null
                      ? const CircularProgressIndicator()
                      : Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Padding(
                              padding: const EdgeInsets.all(16),
                              child: Text(_loadError!),
                            ),
                            OutlinedButton(
                              onPressed: _refresh,
                              child: const Text('Retry'),
                            ),
                            TextButton(
                              onPressed: () async {
                                try {
                                  await widget.client.auth.signOut(
                                    scope: SignOutScope.local,
                                  );
                                } catch (_) {}
                              },
                              child: const Text('Sign out'),
                            ),
                          ],
                        ),
                )
              : Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 540),
                    child: RefreshIndicator(
                      onRefresh: _refresh,
                      child: ListView(
                        physics: const AlwaysScrollableScrollPhysics(),
                        key: ValueKey(_destination),
                        padding: const EdgeInsets.all(18),
                        children: [
                          if (_loadError != null) _tile(Text(_loadError!)),
                          if (_notice != null)
                            _tile(
                              Semantics(
                                liveRegion: true,
                                child: Text(_notice!),
                              ),
                            ),
                          ..._content(workspace),
                        ],
                      ),
                    ),
                  ),
                ),
        ),
        bottomNavigationBar: workspace == null
            ? null
            : SafeArea(
                minimum: const EdgeInsets.fromLTRB(16, 4, 16, 10),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(30),
                  child: NavigationBar(
                    backgroundColor: Theme.of(context).colorScheme.surface,
                    height: 66,
                    labelBehavior:
                        NavigationDestinationLabelBehavior.alwaysHide,
                    selectedIndex: math.min(3, _destination),
                    onDestinationSelected: (index) =>
                        setState(() => _destination = index),
                    destinations: const [
                      NavigationDestination(
                        icon: Icon(Icons.home_outlined),
                        label: 'Today',
                      ),
                      NavigationDestination(
                        icon: Icon(Icons.lightbulb_outline),
                        label: 'Idea Bank',
                      ),
                      NavigationDestination(
                        icon: Icon(Icons.calendar_month_outlined),
                        label: 'Calendar',
                      ),
                      NavigationDestination(
                        icon: Icon(Icons.bar_chart_rounded),
                        label: 'Publishing Rhythm',
                      ),
                    ],
                  ),
                ),
              ),
      ),
    );
  }

  List<Widget> _content(Workspace workspace) {
    final textTheme = Theme.of(context).textTheme;
    final ideas = workspace.ideas
        .where((idea) => idea['isDeleted'] != true)
        .toList();
    final capture = FilledButton.icon(
      onPressed: _writing ? null : _capture,
      icon: const Icon(Icons.add),
      label: const Text('New idea'),
    );
    late final rhythm = Rhythm.from(workspace, DateTime.now());
    Widget heading(String title) => Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Text(title, style: textTheme.headlineSmall),
    );
    switch (_destination) {
      case 0:
        return [
          heading(workspace.profile['studioName'] as String? ?? 'Today'),
          Row(
            children: [
              Expanded(
                child: _tile(
                  TextButton(
                    onPressed: () => setState(() => _destination = 3),
                    child: Text('Streak\n${rhythm.streak} weeks'),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _tile(
                  TextButton(
                    onPressed: () => setState(() => _destination = 3),
                    child: Text(
                      'Monthly progress\n${rhythm.current.score}/100',
                    ),
                  ),
                ),
              ),
            ],
          ),
          _tile(
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Start something new', style: textTheme.titleMedium),
                const SizedBox(height: 12),
                capture,
              ],
            ),
          ),
          _tile(
            Text(
              '${rhythm.weeklyPosts} of ${rhythm.weeklyGoal} posts this week',
            ),
          ),
        ];
      case 1:
        return [
          heading('Idea Bank'),
          Align(alignment: Alignment.centerLeft, child: capture),
          if (ideas.isEmpty)
            _tile(const Text('Your saved ideas will appear here.')),
          for (final idea in ideas) _ideaTile(idea),
        ];
      case 2:
        final scheduled = ideas
            .where((idea) => idea['scheduledFor'] == dayKey(_date))
            .toList();
        return [
          heading('Calendar'),
          _tile(
            CalendarDatePicker(
              initialDate: _date,
              firstDate: DateTime(2000),
              lastDate: DateTime(2100),
              onDateChanged: (date) => setState(() => _date = date),
            ),
          ),
          Text(
            MaterialLocalizations.of(context).formatFullDate(_date),
            style: textTheme.titleMedium,
          ),
          if (scheduled.isEmpty)
            _tile(
              const Text(
                'No posts scheduled. Schedule an idea from Idea Bank.',
              ),
            ),
          for (final idea in scheduled) _ideaTile(idea),
        ];
      case 3:
        final current = rhythm.current;
        final previous = rhythm.previous;
        final locale = MaterialLocalizations.of(context);
        final previousPace = previous
            .values[math.min(current.values.length - 1, previous.length)];
        return [
          heading('Publishing Rhythm'),
          _tile(
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${rhythm.weeklyPosts} of ${rhythm.weeklyGoal} published this week',
                  style: textTheme.titleMedium,
                ),
                const SizedBox(height: 10),
                LinearProgressIndicator(
                  value: math.min(1, rhythm.weeklyPosts / rhythm.weeklyGoal),
                ),
              ],
            ),
          ),
          _tile(
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Monthly performance', style: textTheme.titleMedium),
                const SizedBox(height: 8),
                Text(
                  '${locale.formatMonthYear(current.start)} · ${current.score}/100',
                ),
                if (previous.history)
                  Text(
                    '${locale.formatMonthYear(previous.start)} · ${previous.score}/100',
                  ),
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  child: SizedBox(
                    height: 125,
                    width: double.infinity,
                    child: CustomPaint(
                      painter: _MonthChart(
                        rhythm,
                        Theme.of(context).colorScheme,
                      ),
                    ),
                  ),
                ),
                Text(
                  !previous.history
                      ? 'Comparison starts next month.'
                      : current.score == previousPace
                      ? 'On pace with last month'
                      : current.score > previousPace
                      ? 'Ahead of last month’s pace'
                      : 'Behind last month’s pace',
                ),
              ],
            ),
          ),
        ];
      default:
        return [
          heading('Padi'),
          if (_activeThread != null)
            TextButton(
              onPressed: _asking || _unsavedChat != null
                  ? null
                  : () => setState(() => _activeThread = null),
              child: const Text('Start a new conversation'),
            ),
          TextField(
            controller: _prompt,
            minLines: 2,
            maxLines: 4,
            maxLength: 4000,
            decoration: const InputDecoration(
              labelText: 'Ask Padi',
              border: OutlineInputBorder(),
            ),
          ),
          Align(
            alignment: Alignment.centerLeft,
            child: FilledButton(
              onPressed: _asking || _unsavedChat != null ? null : _ask,
              child: Text(_asking ? 'Padi is thinking…' : 'Send'),
            ),
          ),
          if (_unsavedChat case final pending?)
            _tile(
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(pending.response),
                  OutlinedButton(
                    onPressed: _writing ? null : _saveChat,
                    child: const Text('Save reply'),
                  ),
                ],
              ),
            ),
          const SizedBox(height: 12),
          for (final chat in workspace.sessions)
            _tile(
              ExpansionTile(
                key: ValueKey("${chat['id']}:${chat['updatedAt']}"),
                initiallyExpanded: chat['id'] == _activeThread,
                tilePadding: EdgeInsets.zero,
                title: Text(chat['title'] as String? ?? 'Conversation'),
                expandedAlignment: Alignment.centerLeft,
                children: [
                  TextButton(
                    onPressed: _asking || _unsavedChat != null
                        ? null
                        : () => setState(
                            () => _activeThread = chat['id'] as String,
                          ),
                    child: Text(
                      chat['id'] == _activeThread
                          ? 'Current conversation'
                          : 'Continue conversation',
                    ),
                  ),
                  for (final message
                      in (chat['messages'] as List).whereType<Map>())
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(message['sender'] == 'user' ? 'You' : 'Padi'),
                      subtitle: SelectableText(
                        message['text'] as String? ?? '',
                      ),
                    ),
                ],
              ),
            ),
        ];
    }
  }

  Widget _ideaTile(Json idea) => _tile(
    Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          idea['title'] as String,
          style: Theme.of(context).textTheme.titleMedium,
        ),
        if ((idea['note'] as String? ?? '').isNotEmpty)
          Text(idea['note'] as String),
        if (idea['audioRecording'] case final Map<String, dynamic> recording)
          VoicePlayback(
            key: ValueKey('${idea['id']}:${recording['recordedAt']}'),
            recording: recording,
          ),
        if (idea['scheduledFor'] case final String date)
          Text('Scheduled for $date'),
        Wrap(
          spacing: 8,
          children: [
            TextButton(
              onPressed: _writing ? null : () => _schedule(idea),
              child: const Text('Schedule'),
            ),
            if (idea['status'] != 'posted')
              TextButton(
                onPressed: _writing ? null : () => _publish(idea),
                child: const Text('Mark as published'),
              ),
          ],
        ),
      ],
    ),
  );

  Widget _tile(Widget child) => Card(
    margin: const EdgeInsets.only(bottom: 10),
    elevation: 0,
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
    child: Padding(padding: const EdgeInsets.all(14), child: child),
  );
}

class _MonthChart extends CustomPainter {
  _MonthChart(this.rhythm, this.colors);
  final Rhythm rhythm;
  final ColorScheme colors;

  @override
  void paint(Canvas canvas, Size size) {
    final width = size.width - 4;
    final height = size.height - 4;
    final grid = Paint()
      ..color = colors.outlineVariant
      ..strokeWidth = 1;
    for (final y in [2.0, height / 2 + 2, height + 2]) {
      canvas.drawLine(Offset(2, y), Offset(width + 2, y), grid);
    }
    final length = math.max(rhythm.current.length, rhythm.previous.length);
    void draw(MonthlySeries series, Color color, double thickness) {
      final line = Path();
      for (var i = 0; i < series.values.length; i++) {
        final x = 2 + i * width / length;
        final y = 2 + height * (1 - series.values[i] / 100);
        if (i == 0) {
          line.moveTo(x, y);
        } else {
          line.lineTo(x, y);
        }
      }
      canvas.drawPath(
        line,
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round
          ..strokeWidth = thickness,
      );
    }

    if (rhythm.previous.history) draw(rhythm.previous, colors.outline, 1.5);
    draw(rhythm.current, colors.primary, 2.5);
  }

  @override
  bool shouldRepaint(_MonthChart oldDelegate) =>
      oldDelegate.rhythm != rhythm || oldDelegate.colors != colors;
}
