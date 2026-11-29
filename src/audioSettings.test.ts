import { describe, expect, it } from 'vitest';
import { defaultAudioSettings, defaultSpeechSettings, maxSoundBytes, readSoundFile, recordedSounds, tones, validateAudioSettings, validateSpeechSettings } from './audioSettings';
import { defaults, validateConfig } from './engine';
import { drawStages, spokenDraw } from './drawStages';

describe('audio and read-aloud configuration', () => {
  it('round-trips per-event choices, custom clips and voice preferences through config JSON', () => {
    const config = defaults();
    config.audio = { enabled: false, volume: .6, events: { ...config.audio.events, button: 'off', shuffle: 'rose', reveal: { name: '揭晓.wav', data: 'data:audio/wav;base64,QUJD' } } };
    config.speech = { autoRead: true, voiceURI: 'local-voice', rate: .9 };
    expect(validateConfig(JSON.parse(JSON.stringify(config)))).toEqual(config);
  });

  it('upgrades untouched v7 default sounds while keeping independently customized choices', () => {
    const legacyEvents = { button: 'tap', shuffle: 'cards', reveal: 'bell', penalty: 'low', dice: 'roll', step: 'softstep' };
    const config = defaults();
    const migrated = validateConfig({ ...config, version: 7, audio: { ...config.audio, events: legacyEvents } });
    expect(migrated.audio.events).toEqual(defaultAudioSettings().events);
    const selected = { ...legacyEvents, dice: 'wood' };
    expect(validateConfig({ ...config, version: 7, audio: { ...config.audio, events: selected } }).audio.events).toEqual(selected);
    expect(validateAudioSettings({ ...config.audio, events: selected }).events).toEqual(selected);
    expect(Object.keys(recordedSounds).length).toBeGreaterThanOrEqual(10);
    expect(Object.keys(tones).length).toBeGreaterThanOrEqual(16);
  });

  it('rejects remote audio and oversized clips, and fills defaults for omitted events', () => {
    const audio = defaultAudioSettings();
    expect(validateAudioSettings({ ...audio, events: { button: 'off' } }).events).toEqual({ ...audio.events, button: 'off' });
    expect(() => validateAudioSettings({ ...audio, events: { button: { name: 'clip', data: 'https://example.org/audio.mp3' } } })).toThrow(/音效/);
    expect(() => validateAudioSettings({ ...audio, events: { button: { name: 'clip', data: 'data:audio/wav;base64,' + 'A'.repeat(maxSoundBytes * 2) } } })).toThrow(/音效/);
    expect(() => validateSpeechSettings({ ...defaultSpeechSettings(), rate: 2 })).toThrow(/语速/);
  });

  it('embeds an uploaded clip byte-for-byte and rejects unsupported or oversized files', async () => {
    const bytes = Uint8Array.from([82, 73, 70, 70, 0, 255]);
    const clip = await readSoundFile(new File([bytes], 'test.WAV'));
    expect(clip.name).toBe('test.WAV');
    expect(clip.data).toMatch(/^data:audio\/wav;base64,/);
    expect(Uint8Array.from(atob(clip.data.split(',')[1]), char => char.charCodeAt(0))).toEqual(bytes);
    await expect(readSoundFile(new File([bytes], 'test.html'))).rejects.toThrow(/请选择/);
    await expect(readSoundFile(new File([new Uint8Array(maxSoundBytes + 1)], 'test.wav'))).rejects.toThrow(/192 KB/);
  });

  it('speaks the final stages and trigger in display order', () => {
    const { pools } = defaults();
    const pool = pools[0];
    const parts = drawStages(pool, pool.options[0], { active: '队长', passive: '狐狸' }, () => 0);
    expect(spokenDraw(parts, '狐狸答错。').split('\n')).toEqual([
      parts[0].value, '次数，2 次。', '额外限制，队长只念一个字。', '惩罚触发条件，狐狸答错。',
    ]);
  });
});
