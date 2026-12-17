import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import 'package:supabase_flutter/supabase_flutter.dart';
import 'account_gate.dart';
import 'connected_studio.dart';
import 'secure_session.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  const url = String.fromEnvironment('LOAM_SUPABASE_URL');
  const publicKey = String.fromEnvironment('LOAM_SUPABASE_PUBLISHABLE_KEY');
  if (url.isEmpty || !publicKey.startsWith('sb_publishable_')) {
    runApp(const LoamPreview());
    return;
  }
  try {
    final project = await Supabase.initialize(
      url: url,
      publishableKey: publicKey,
      authOptions: const FlutterAuthClientOptions(
        authFlowType: AuthFlowType.pkce,
        localStorage: SecureSessionStorage(),
      ),
    );
    runApp(LoamPreview(client: project.client));
  } catch (_) {
    runApp(
      const MaterialApp(
        home: Scaffold(
          body: Center(
            child: Text('Couldn’t open LOAM. Close and reopen the app.'),
          ),
        ),
      ),
    );
  }
}

class LoamPreview extends StatefulWidget {
  const LoamPreview({super.key, this.client});
  final SupabaseClient? client;

  @override
  State<LoamPreview> createState() => _LoamPreviewState();
}

class _LoamPreviewState extends State<LoamPreview> {
  ThemeMode _theme = ThemeMode.system;

  ThemeData _palette(Brightness brightness) {
    final dark = brightness == Brightness.dark;
    final colors =
        ColorScheme.fromSeed(
          seedColor: const Color(0xff4b9760),
          brightness: brightness,
        ).copyWith(
          primary: dark ? const Color(0xffa5d9ae) : const Color(0xff205841),
          onPrimary: dark ? const Color(0xff142a1c) : Colors.white,
          surface: dark ? const Color(0xff1c2a38) : Colors.white,
          onSurface: dark ? const Color(0xfff2f7ff) : const Color(0xff192b36),
        );
    return ThemeData(
      colorScheme: colors,
      useMaterial3: true,
      scaffoldBackgroundColor: Colors.transparent,
      textTheme: const TextTheme(
        headlineSmall: TextStyle(
          fontWeight: FontWeight.w800,
          letterSpacing: -.6,
        ),
        titleMedium: TextStyle(fontWeight: FontWeight.w700),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'LOAM mobile preview',
    debugShowCheckedModeBanner: false,
    theme: _palette(Brightness.light),
    darkTheme: _palette(Brightness.dark),
    themeMode: _theme,
    home: widget.client != null
        ? AccountGate(
            client: widget.client!,
            studio: (user) => ConnectedStudio(
              client: widget.client!,
              user: user,
              onAppearance: (mode) {
                if (mode != _theme) setState(() => _theme = mode);
              },
            ),
          )
        : Studio(
            appearance: _theme,
            onAppearance: (mode) => setState(() => _theme = mode),
          ),
  );
}

class Idea {
  const Idea(this.title, this.note);
  final String title;
  final String note;
}

class Studio extends StatefulWidget {
  const Studio({
    super.key,
    required this.appearance,
    required this.onAppearance,
  });
  final ThemeMode appearance;
  final ValueChanged<ThemeMode> onAppearance;

  @override
  State<Studio> createState() => _StudioState();
}

class _StudioState extends State<Studio> {
  int _destination = 0;
  final List<Idea> _ideas = [
    const Idea(
      'A five-minute desk reset',
      'Film a before and after, then share one tip.',
    ),
  ];

  Future<void> _capture() async {
    final idea = await showModalBottomSheet<Idea>(
      context: context,
      useSafeArea: true,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => const CaptureIdea(),
    );
    if (mounted && idea != null) {
      setState(() {
        _ideas.insert(0, idea);
        _destination = 1;
      });
    }
  }

  void _openAppearance() {
    showModalBottomSheet<void>(
      context: context,
      useSafeArea: true,
      showDragHandle: true,
      builder: (sheetContext) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Appearance',
                style: Theme.of(context).textTheme.headlineSmall,
              ),
              for (final (mode, label) in [
                (ThemeMode.light, 'Light'),
                (ThemeMode.dark, 'Dark'),
                (ThemeMode.system, 'System'),
              ])
                ListTile(
                  title: Text(label),
                  trailing: widget.appearance == mode
                      ? const Icon(Icons.check)
                      : null,
                  onTap: () {
                    widget.onAppearance(mode);
                    Navigator.pop(sheetContext);
                  },
                ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final dark = theme.brightness == Brightness.dark;
    final colors = theme.colorScheme;
    final reducedMotion = MediaQuery.disableAnimationsOf(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topRight,
          end: Alignment.bottomLeft,
          colors: dark
              ? const [Color(0xff15352e), Color(0xff111b25), Color(0xff182739)]
              : const [Color(0xffd4ebe5), Color(0xfff4f7ff), Color(0xffdcecf7)],
        ),
      ),
      child: Scaffold(
        appBar: AppBar(
          centerTitle: true,
          backgroundColor: Colors.transparent,
          surfaceTintColor: Colors.transparent,
          leading: IconButton(
            tooltip: 'Appearance',
            icon: const Icon(Icons.tune),
            onPressed: _openAppearance,
          ),
          title: SvgPicture.asset(
            dark
                ? 'assets/loam-wordmark-dark.svg'
                : 'assets/loam-wordmark-light.svg',
            width: 108,
            semanticsLabel: 'LOAM',
          ),
        ),
        body: SafeArea(
          top: false,
          bottom: false,
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 540),
              child: AnimatedSwitcher(
                duration: reducedMotion
                    ? Duration.zero
                    : const Duration(milliseconds: 160),
                child: ListView(
                  key: ValueKey(_destination),
                  padding: const EdgeInsets.fromLTRB(18, 12, 18, 20),
                  children: _content(context),
                ),
              ),
            ),
          ),
        ),
        bottomNavigationBar: SafeArea(
          minimum: const EdgeInsets.fromLTRB(16, 4, 16, 10),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(30),
            child: NavigationBar(
              backgroundColor: colors.surface,
              height: 66,
              labelBehavior: NavigationDestinationLabelBehavior.alwaysHide,
              selectedIndex: _destination,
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

  List<Widget> _content(BuildContext context) {
    final heading = Theme.of(context).textTheme.headlineSmall;
    final action = FilledButton.icon(
      onPressed: _capture,
      icon: const Icon(Icons.add),
      label: const Text('New idea'),
    );
    switch (_destination) {
      case 0:
        return [
          Text('Today', style: heading),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: _metric(
                  Icons.local_fire_department_outlined,
                  'Streak',
                  '0 weeks',
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _metric(Icons.show_chart, 'Monthly progress', 'Preview'),
              ),
            ],
          ),
          const SizedBox(height: 14),
          _tile(
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Start something new', style: heading),
                const SizedBox(height: 6),
                const Text('Capture an idea while it’s fresh.'),
                const SizedBox(height: 12),
                action,
              ],
            ),
          ),
        ];
      case 1:
        return [
          Text('Idea Bank', style: heading),
          Align(alignment: Alignment.centerLeft, child: action),
          for (final idea in _ideas)
            _tile(
              ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(idea.title),
                subtitle: idea.note.isEmpty ? null : Text(idea.note),
              ),
            ),
        ];
      case 2:
        return [
          Text('Calendar', style: heading),
          const SizedBox(height: 12),
          _tile(
            CalendarDatePicker(
              initialDate: DateTime.now(),
              firstDate: DateTime(2020),
              lastDate: DateTime(2100),
              onDateChanged: (_) {},
            ),
          ),
          _tile(
            const Text(
              'Your posting schedule will appear here when account sync is connected.',
            ),
          ),
        ];
      default:
        return [
          Text('Publishing Rhythm', style: heading),
          const SizedBox(height: 12),
          _tile(
            const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Weekly publishing goal'),
                SizedBox(height: 8),
                Text('0 of 3 published'),
                SizedBox(height: 10),
                LinearProgressIndicator(value: 0),
              ],
            ),
          ),
          _tile(
            const Text(
              'Monthly progress will appear when publishing history is connected.',
            ),
          ),
        ];
    }
  }

  Widget _metric(IconData icon, String title, String value) => _tile(
    InkWell(
      onTap: () => setState(() => _destination = 3),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon),
          const SizedBox(height: 5),
          Text(title),
          Text(value, style: Theme.of(context).textTheme.titleMedium),
        ],
      ),
    ),
  );

  Widget _tile(Widget child) => Card(
    elevation: 0,
    margin: const EdgeInsets.only(bottom: 10),
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
    child: Padding(padding: const EdgeInsets.all(16), child: child),
  );
}

class CaptureIdea extends StatefulWidget {
  const CaptureIdea({super.key});

  @override
  State<CaptureIdea> createState() => _CaptureIdeaState();
}

class _CaptureIdeaState extends State<CaptureIdea> {
  final _title = TextEditingController();
  final _note = TextEditingController();

  @override
  void dispose() {
    _title.dispose();
    _note.dispose();
    super.dispose();
  }

  void _save() {
    final title = _title.text.trim();
    final note = _note.text.trim();
    if (title.isEmpty && note.isEmpty) return;
    Navigator.of(
      context,
    ).pop(Idea(title.isEmpty ? 'Untitled idea' : title, note));
  }

  @override
  Widget build(BuildContext context) => SafeArea(
    child: SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(
        20,
        0,
        20,
        20 + MediaQuery.viewInsetsOf(context).bottom,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('New idea', style: Theme.of(context).textTheme.headlineSmall),
          const SizedBox(height: 12),
          TextField(
            controller: _title,
            decoration: const InputDecoration(labelText: 'Idea title'),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _note,
            maxLines: 5,
            decoration: const InputDecoration(
              labelText: 'Notes',
              alignLabelWithHint: true,
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 14),
          FilledButton(onPressed: _save, child: const Text('Save to preview')),
        ],
      ),
    ),
  );
}
