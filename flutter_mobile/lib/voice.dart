import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/material.dart';
import 'package:record/record.dart';
import 'workspace.dart';

class VoicePlayback extends StatefulWidget {
  const VoicePlayback({super.key, required this.recording});
  final Json recording;
  @override
  State<VoicePlayback> createState() => _VoicePlaybackState();
}

class _VoicePlaybackState extends State<VoicePlayback> {
  AudioPlayer? _player;
  StreamSubscription<PlayerState>? _states;
  Directory? _directory;
  bool _playing = false;
  bool _busy = false;
  String? _error;

  Future<void> _toggle() async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final player = _player ??= AudioPlayer();
      _states ??= player.onPlayerStateChanged.listen((state) {
        if (mounted) setState(() => _playing = state == PlayerState.playing);
      });
      if (_playing) {
        await player.pause();
      } else if (player.state == PlayerState.paused) {
        await player.resume();
      } else {
        final data = UriData.parse(widget.recording['dataUrl'] as String);
        final extension = switch (data.mimeType) {
          'audio/mp4' || 'audio/m4a' || 'audio/x-m4a' => 'm4a',
          'audio/webm' => 'webm',
          'audio/ogg' => 'ogg',
          'audio/wav' => 'wav',
          'audio/mpeg' => 'mp3',
          _ => throw const FormatException('Unsupported recording'),
        };
        final directory = _directory ??= await Directory.systemTemp.createTemp(
          'loam-play-',
        );
        if (!mounted) {
          await directory.delete(recursive: true);
          return;
        }
        final file = await File(
          '${directory.path}/voice.$extension',
        ).writeAsBytes(data.contentAsBytes());
        if (!mounted) return;
        await player.play(DeviceFileSource(file.path, mimeType: data.mimeType));
      }
    } catch (_) {
      if (mounted)
        setState(
          () => _error = 'This recording couldn’t be played on this device.',
        );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    final directory = _directory;
    unawaited(_states?.cancel());
    Future<void> release() async {
      try {
        await _player?.dispose();
        if (directory != null && await directory.exists())
          await directory.delete(recursive: true);
      } catch (_) {
        /* The OS can clear temporary files. */
      }
    }

    unawaited(release());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      OutlinedButton.icon(
        onPressed: _busy ? null : _toggle,
        icon: Icon(_playing ? Icons.pause : Icons.play_arrow),
        label: Text(_playing ? 'Pause recording' : 'Play recording'),
      ),
      if (_error != null) Text(_error!),
    ],
  );
}

class CloudCapture extends StatefulWidget {
  const CloudCapture({super.key, required this.save});
  final Future<void> Function(String id, Json fields) save;
  @override
  State<CloudCapture> createState() => _CloudCaptureState();
}

class _CloudCaptureState extends State<CloudCapture>
    with WidgetsBindingObserver {
  final _id = newId();
  final _title = TextEditingController();
  final _note = TextEditingController();
  AudioRecorder? _recorder;
  Directory? _directory;
  final _elapsed = Stopwatch();
  Timer? _limit;
  Json? _recording;
  bool _recordingNow = false;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if ((state == AppLifecycleState.paused ||
            state == AppLifecycleState.detached) &&
        _recordingNow) {
      unawaited(_stop());
    }
  }

  Future<void> _start() async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final recorder = _recorder ??= AudioRecorder();
      if (!await recorder.hasPermission()) {
        if (mounted)
          setState(
            () => _error =
                'Microphone access is off. You can still type your idea.',
          );
        return;
      }
      if (!mounted) return;
      final directory = _directory ??= await Directory.systemTemp.createTemp(
        'loam-rec-',
      );
      if (!mounted) {
        await directory.delete(recursive: true);
        return;
      }
      await recorder.start(
        const RecordConfig(
          encoder: AudioEncoder.aacLc,
          bitRate: 32000,
          sampleRate: 24000,
          numChannels: 1,
        ),
        path: '${directory.path}/voice.m4a',
      );
      if (!mounted) return;
      _elapsed
        ..reset()
        ..start();
      _limit = Timer(const Duration(seconds: 60), () => unawaited(_stop()));
      setState(() {
        _recording = null;
        _recordingNow = true;
      });
    } catch (_) {
      if (mounted)
        setState(
          () => _error =
              'Recording couldn’t start. You can still type your idea.',
        );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _stop() async {
    if (_busy || !_recordingNow) return;
    setState(() => _busy = true);
    _limit?.cancel();
    _elapsed.stop();
    try {
      final path = await _recorder?.stop();
      if (path == null) throw const FormatException('Recording unavailable');
      final file = File(path);
      final length = await file.length();
      if (length <= 0 || length > 512 * 1024)
        throw const FormatException('Recording size');
      final bytes = await file.readAsBytes();
      if (mounted)
        setState(
          () => _recording = {
            'dataUrl': 'data:audio/mp4;base64,${base64Encode(bytes)}',
            'duration': _elapsed.elapsedMilliseconds / 1000,
            'recordedAt': DateTime.now().toUtc().toIso8601String(),
          },
        );
    } catch (_) {
      if (mounted)
        setState(
          () => _error = 'The recording couldn’t be saved. Try a shorter take.',
        );
    } finally {
      if (mounted)
        setState(() {
          _recordingNow = false;
          _busy = false;
        });
    }
  }

  Future<void> _save() async {
    if (_busy || _recordingNow) return;
    final title = _title.text.trim();
    final note = _note.text.trim();
    if (title.isEmpty && note.isEmpty && _recording == null) {
      setState(() => _error = 'Add a title, note, or recording first.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.save(_id, {
        'title': title.isEmpty ? 'Untitled idea' : title,
        'note': note,
        if (_recording != null) 'audioRecording': _recording,
      });
      if (mounted) Navigator.of(context).pop();
    } catch (_) {
      if (mounted)
        setState(
          () =>
              _error = 'Your idea is still here. Reconnect and tap Save again.',
        );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _limit?.cancel();
    _title.dispose();
    _note.dispose();
    final directory = _directory;
    Future<void> release() async {
      try {
        await _recorder?.dispose();
        if (directory != null && await directory.exists())
          await directory.delete(recursive: true);
      } catch (_) {
        /* The OS can clear temporary files. */
      }
    }

    unawaited(release());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_busy && !_recordingNow,
    child: SafeArea(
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
              maxLength: 200,
              decoration: const InputDecoration(labelText: 'Idea title'),
            ),
            TextField(
              controller: _note,
              minLines: 4,
              maxLines: 4,
              maxLength: 4000,
              decoration: const InputDecoration(
                labelText: 'Notes',
                border: OutlineInputBorder(),
              ),
            ),
            OutlinedButton.icon(
              onPressed: _busy
                  ? null
                  : _recordingNow
                  ? _stop
                  : _start,
              icon: Icon(
                _recordingNow ? Icons.stop_circle_outlined : Icons.mic_none,
              ),
              label: Text(
                _recordingNow
                    ? 'Stop recording'
                    : _recording == null
                    ? 'Record voice idea'
                    : 'Record another take',
              ),
            ),
            if (_recording != null)
              VoicePlayback(key: ObjectKey(_recording), recording: _recording!),
            if (_error != null)
              Semantics(liveRegion: true, child: Text(_error!)),
            const SizedBox(height: 8),
            TextButton(
              onPressed: _busy || _recordingNow
                  ? null
                  : () => Navigator.of(context).pop(),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: _busy || _recordingNow ? null : _save,
              child: Text(_busy ? 'Please wait…' : 'Save idea'),
            ),
          ],
        ),
      ),
    ),
  );
}
