"""Write the original editable MIDI score for «Против течения»."""
from pathlib import Path
from random import Random
from struct import pack

HERE = Path(__file__).resolve().parent
PPQ = 480
TEMPO = 540541  # dotted quarter = 74 in 6/8
EIGHTH = PPQ // 2
BARS = 24
DURATION = BARS * 6 * EIGHTH
INSTRUMENTS = [
    ('English horn', 69, 56, 95),
    ('Viola', 41, 82, 95),
    ('Cello', 42, 41, 96),
    ('Harp', 46, 78, 101),
    ('Pizzicato basses', 45, 60, 88),
    ('Alto flute', 73, 85, 87),
]

# Em(add9), D, A/C#, Bsus, G, D/F#, Cmaj7, B7; the central reach opens into G.
HARMONY = [
    (40,(52,59,66,67)), (38,(50,57,62,66)), (37,(52,57,61,64)), (35,(47,54,59,64)),
    (43,(50,55,59,64)), (42,(50,57,62,66)), (36,(48,55,59,64)), (35,(47,54,57,63)),
    (43,(50,55,59,62)), (38,(50,57,62,66)), (40,(52,59,64,67)), (36,(48,55,60,64)),
    (45,(52,57,60,64)), (43,(50,55,59,62)), (42,(54,57,62,66)), (35,(47,54,57,63)),
    (40,(52,59,66,67)), (38,(50,57,62,66)), (37,(52,57,61,64)), (36,(48,55,59,64)),
    (43,(50,55,59,62)), (45,(52,57,60,64)), (35,(47,54,59,64)), (35,(47,54,57,63)),
]
# (position in eighths, duration, pitch). Phrases breathe across bar lines.
MELODY = [
    [(1,1,59),(2,.9,62),(3,2.5,64)], [(0,2,66),(2,.8,64),(3,2.6,62)],
    [(.5,2.3,61),(3,1.5,57),(5,.88,59)], [(0,4,59)],
    [(1,.85,62),(2,.82,64),(3,2.65,67)], [(0,1.8,69),(2,.85,67),(3,2.5,66)],
    [(0,2.8,64),(3,1.7,62),(5,.9,60)], [(0,3.7,59),(4.5,1,63)],
    [(0,2.7,67),(3,1.8,71),(5,.83,69)], [(0,3.5,69),(4,1.8,66)],
    [(0,1.9,67),(2,.85,66),(3,2.7,64)], [(0,3.8,67)],
    [(.6,1.3,69),(2,.85,71),(3,2.65,72)], [(0,2.8,71),(3,1.7,67),(5,.83,66)],
    [(0,2.75,69),(3,1.9,66)], [(0,3,63),(4.25,1.4,59)],
    [(1,1,59),(2,.9,62),(3,2.6,64)], [(0,2.6,69),(3,1.7,66),(5,.85,62)],
    [(.5,2.4,61),(3,1.45,57),(5,.8,59)], [(0,2.8,60),(3,1.8,64)],
    [(0,1.85,67),(2,.8,66),(3,2.65,62)], [(0,2.7,64),(3,2.5,60)],
    [(0,2.7,59),(3,2.45,64)], [(0,2.4,63),(3,1,59)],
]

def make_score():
    rng = Random(887601)
    events = []
    def event(tick, status, a, b=None):
        events.append((max(0, round(tick)), bytes([status, a] + ([] if b is None else [b]))))
    def note(bar, channel, start, length, pitch, velocity):
        human = rng.randint(-5, 5)
        at = max(0, round((bar * 6 + start) * EIGHTH + human))
        event(at, 144 + channel, pitch, max(1, min(120, velocity + rng.randint(-3, 3))))
        event(min(DURATION - 1, at + max(1, length * EIGHTH)), 128 + channel, pitch, 0)
    for i, (_, program, pan, volume) in enumerate(INSTRUMENTS):
        for cc, value in [(7,volume), (10,pan), (91,37), (93,9)]:
            event(0, 176+i, cc, value)
        event(0, 192+i, program)
    event(0, 185, 7, 82)
    for bar, ((bass, chord), melody) in enumerate(zip(HARMONY, MELODY)):
        lift = 6 if 8 <= bar < 16 else 0
        for beat, length, pitch in melody:
            voice = 0 if bar < 8 or 16 <= bar < 20 else 1
            note(bar, voice, beat, length, pitch, 74 + lift)
            if 12 <= bar < 16:
                note(bar, 0, beat+.035, length*.95, pitch-12, 59)
        # Cello and harp suggest the two halves of the rowing stroke.
        note(bar, 2, 0, 2.55, bass + 12, 64 + lift)
        note(bar, 2, 3, 2.5 if bar%4 != 2 else 1.6, chord[1], 57+lift)
        note(bar, 4, 0, .93, bass, 73)
        note(bar, 4, 3, .74, bass + (7 if bar % 4 == 1 else 0), 62)
        plucks = [(0,0),(1.5,1),(2.5,3),(3.0,2),(4.5,1)] if bar%2==0 else [(0,0),(1,2),(2,1),(3,3),(4.65,2)]
        for t, i in plucks:
            note(bar, 3, t, 1.43, chord[i] + (12 if i < 2 else 0), (69 if t==0 else 57) + lift)
        # A short response in the second half of the phrase leaves the main voice clear.
        if bar in [3,7,11,15,19,23]:
            reply = [(3.25,.76,chord[1]+12),(4.17,.66,chord[2]+12),(5,0.77,chord[0]+12)]
            for t, dur, pitch in reply:
                note(bar, 5, t, dur, pitch, 63 if bar < 12 else 67)
        if bar in [2,6,18,22]:
            note(bar, 1, .3, 2.1, chord[0]+7, 55)
            note(bar, 1, 3.1, 2.15, chord[1], 63)
        if 4 <= bar <= 22:
            note(bar, 9, 0, .7, 41, 53+lift)
            note(bar, 9, 3.04, .54, 43, 47+lift)
            if bar%4==3:
                note(bar, 9, 5, .26, 45, 39)
        if 8 <= bar < 20 and bar % 2 == 1:
            note(bar, 9, 2, .18, 82, 35)
            note(bar, 9, 5, .18, 82, 30)
    return sorted(events, key=lambda e:e[0])

def vlq(n):
    result = bytearray([n & 127])
    n >>= 7
    while n:
        result.insert(0, 128 | n & 127)
        n >>= 7
    return bytes(result)

def write_midi(events):
    data = bytearray(b'\x00\xff\x51\x03' + TEMPO.to_bytes(3,'big') + b'\x00\xff\x58\x04\x06\x03\x24\x08')
    tick = 0
    for at, payload in events:
        data.extend(vlq(at-tick) + payload)
        tick = at
    data.extend(vlq(DURATION-tick) + b'\xff\x2f\x00')
    (HERE/'against-the-current.mid').write_bytes(b'MThd' + pack('>IHHH',6,0,1,PPQ) + b'MTrk' + pack('>I',len(data)) + data)

if __name__ == '__main__':
    write_midi(make_score())
