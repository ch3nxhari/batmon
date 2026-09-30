import { useState } from 'react';
import { Device } from '../types';
import { api } from '../services/api';
import { normalizePairingCode, storeKeysFromPairedDevice } from '../services/deviceKeys';

interface PairingPanelProps {
  device: Device;
  onPaired: () => void;
}

/**
 * Shown when the selected device has no locally stored key. The key is
 * obtained by typing the code the Android app displays after registration.
 */
export function PairingPanel({ device, onPaired }: PairingPanelProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPairing, setIsPairing] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizePairingCode(code);
    if (normalized.length === 0) {
      setError('Enter the code shown on your phone');
      return;
    }

    setIsPairing(true);
    setError(null);
    try {
      const response = await api.pairDevice(normalized);
      if (!response.success || !response.data?.apiKey) {
        setError(response.error || 'Pairing failed. Check the code and try again.');
        return;
      }
      if (response.data.id !== device.id) {
        setError('That code belongs to a different device');
        return;
      }
      storeKeysFromPairedDevice(response.data);
      setCode('');
      onPaired();
    } catch (err) {
      setError((err as Error).message || 'Pairing failed');
    } finally {
      setIsPairing(false);
    }
  };

  return (
    <div className="pairing-panel">
      <h2>Pair “{device.name}”</h2>
      <p className="pairing-hint">
        Open the BatMon app on your phone, tap <strong>Register</strong>, then enter the 6-character
        code it shows below. The code expires after 10 minutes.
      </p>
      <form onSubmit={handleSubmit} className="pairing-form">
        <input
          className="pairing-input"
          value={code}
          onChange={e => setCode(e.target.value)}
          placeholder="ABC123"
          maxLength={8}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-label="Pairing code"
        />
        <button type="submit" className="pairing-submit" disabled={isPairing}>
          {isPairing ? 'Pairing…' : 'Pair'}
        </button>
      </form>
      {error && <p className="pairing-error">{error}</p>}
    </div>
  );
}
