import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

class AccountGate extends StatefulWidget {
  const AccountGate({super.key, required this.client, required this.studio});
  final SupabaseClient client;
  final Widget Function(User user) studio;

  @override
  State<AccountGate> createState() => _AccountGateState();
}

class _AccountGateState extends State<AccountGate> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _busy = false;
  String? _feedback;

  Future<void> _signIn() async {
    if (_busy) return;
    if (_email.text.trim().isEmpty || _password.text.isEmpty) {
      setState(() => _feedback = 'Enter your email address and password.');
      return;
    }
    setState(() {
      _busy = true;
      _feedback = null;
    });
    try {
      await widget.client.auth.signInWithPassword(
        email: _email.text.trim(),
        password: _password.text,
      );
    } on AuthException catch (error) {
      if (mounted)
        setState(
          () => _feedback = error.statusCode == '429'
              ? 'Too many attempts. Wait a moment and try again.'
              : 'Couldn’t sign in. Check your email and password or try again later.',
        );
    } catch (_) {
      if (mounted)
        setState(
          () => _feedback = 'Couldn’t reach LOAM. Check your connection.',
        );
    } finally {
      _password.clear();
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _google() async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _feedback = null;
    });
    try {
      final opened = await widget.client.auth.signInWithOAuth(
        OAuthProvider.google,
        redirectTo: 'app.loamstudio://auth-callback',
        queryParams: {'prompt': 'select_account'},
        authScreenLaunchMode: LaunchMode.externalApplication,
      );
      if (!opened && mounted)
        setState(() => _feedback = 'Couldn’t open Google sign-in. Try again.');
    } catch (_) {
      if (mounted)
        setState(() => _feedback = 'Couldn’t open Google sign-in. Try again.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => StreamBuilder<AuthState>(
    stream: widget.client.auth.onAuthStateChange,
    builder: (context, snapshot) {
      final user = widget.client.auth.currentUser;
      if (user != null) {
        return KeyedSubtree(key: ValueKey(user.id), child: widget.studio(user));
      }
      return Scaffold(
        backgroundColor: Theme.of(context).colorScheme.surface,
        body: SafeArea(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: AutofillGroup(
                child: ListView(
                  shrinkWrap: true,
                  padding: const EdgeInsets.all(24),
                  children: [
                    Text(
                      'Welcome to LOAM',
                      style: Theme.of(context).textTheme.headlineSmall,
                    ),
                    const SizedBox(height: 8),
                    const Text('Sign in to open your account workspace.'),
                    const SizedBox(height: 24),
                    TextField(
                      controller: _email,
                      autofillHints: const [AutofillHints.username],
                      keyboardType: TextInputType.emailAddress,
                      decoration: const InputDecoration(labelText: 'Email'),
                    ),
                    TextField(
                      controller: _password,
                      obscureText: true,
                      autofillHints: const [AutofillHints.password],
                      onSubmitted: (_) => _signIn(),
                      decoration: const InputDecoration(labelText: 'Password'),
                    ),
                    const SizedBox(height: 16),
                    FilledButton(
                      onPressed: _busy ? null : _signIn,
                      child: Text(_busy ? 'Signing in…' : 'Sign in'),
                    ),
                    if (const bool.fromEnvironment('LOAM_ENABLE_GOOGLE'))
                      OutlinedButton(
                        onPressed: _busy ? null : _google,
                        child: const Text('Continue with Google'),
                      ),
                    if (snapshot.hasError && _feedback == null)
                      const Semantics(
                        liveRegion: true,
                        child: Text(
                          'Google sign-in couldn’t finish. Try again from LOAM.',
                        ),
                      ),
                    if (_feedback != null)
                      Semantics(liveRegion: true, child: Text(_feedback!)),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
    },
  );
}
