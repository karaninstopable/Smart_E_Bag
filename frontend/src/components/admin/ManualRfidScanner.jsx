import React, { useState } from 'react';
import { Radio, Plus, Trash2, CheckCircle, AlertCircle, RefreshCw, Zap } from 'lucide-react';
import toast from 'react-hot-toast';

/**
 * ManualRfidScanner Component
 * Allows managers/admins to manually scan, generate, verify, and attach RFID tags to products during addition.
 */
const ManualRfidScanner = ({ tags = [], onTagsChange }) => {
  const [inputTag, setInputTag] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState(null);

  // Auto-generate realistic RFID Tag ID
  const generateRandomTag = () => {
    const prefixes = ['TAG-PROD', 'TAG-ITEM', 'TAG-RFID', 'TAG-EAG'];
    const randomPrefix = prefixes[Math.floor(Math.random() * prefixes.length)];
    const randomHex = Math.floor(1000 + Math.random() * 9000);
    return `${randomPrefix}-${randomHex}`;
  };

  const playScanBeep = () => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1200, ctx.currentTime);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } catch (e) {
      // AudioContext fallback ignored if browser blocks autoplay
    }
  };

  const handleManualAdd = (e) => {
    e?.preventDefault();
    const trimmed = inputTag.trim().toUpperCase();
    if (!trimmed) {
      toast.error('Please enter or scan an RFID tag code');
      return;
    }
    if (tags.includes(trimmed)) {
      toast.error('This RFID tag is already added to this product');
      return;
    }
    onTagsChange([...tags, trimmed]);
    setInputTag('');
    setScanStatus({ type: 'success', message: `Added tag: ${trimmed}` });
    playScanBeep();
  };

  const handleSimulatedScan = () => {
    setIsScanning(true);
    setScanStatus({ type: 'info', message: 'Listening for RFID Tag hardware signal...' });
    
    setTimeout(() => {
      const newTag = generateRandomTag();
      if (!tags.includes(newTag)) {
        onTagsChange([...tags, newTag]);
        setScanStatus({ type: 'success', message: `Hardware RFID Tag Scanned: ${newTag}` });
        playScanBeep();
        toast.success(`RFID Scanned: ${newTag}`);
      } else {
        setScanStatus({ type: 'warning', message: `Tag ${newTag} already present` });
      }
      setIsScanning(false);
    }, 600);
  };

  const handleRemoveTag = (tagToRemove) => {
    onTagsChange(tags.filter((t) => t !== tagToRemove));
    toast.success(`Removed tag ${tagToRemove}`);
  };

  return (
    <div className="bg-slate-900 text-white p-5 rounded-2xl border border-slate-800 shadow-lg space-y-4">
      {/* Header & Status Indicator */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center space-x-2">
          <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-lg">
            <Radio className="w-5 h-5 animate-pulse text-indigo-400" />
          </div>
          <div>
            <h4 className="font-bold text-sm text-slate-100 flex items-center space-x-2">
              <span>Manual RFID Hardware Scanner</span>
              <span className="bg-indigo-500/20 text-indigo-300 text-[10px] font-mono px-2 py-0.5 rounded-full border border-indigo-500/30">
                13.56 MHz / UHF
              </span>
            </h4>
            <p className="text-xs text-slate-400">Scan physical RFID microchips or manually enter tag strings</p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
          </span>
          <span className="text-xs text-emerald-400 font-mono font-medium">SCANNER READY</span>
        </div>
      </div>

      {/* Interactive Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
        <div className="sm:col-span-8 flex space-x-2">
          <input
            type="text"
            placeholder="e.g. TAG-SHIRT-001 or scan via USB RFID reader"
            value={inputTag}
            onChange={(e) => setInputTag(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleManualAdd(e)}
            className="flex-1 bg-slate-800 border border-slate-700 text-white text-sm rounded-xl px-4 py-2.5 focus:outline-none focus:border-indigo-500 font-mono placeholder:text-slate-500"
          />
          <button
            type="button"
            onClick={handleManualAdd}
            className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2.5 rounded-xl font-bold text-xs transition-colors flex items-center space-x-1"
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </button>
        </div>

        <div className="sm:col-span-4">
          <button
            type="button"
            onClick={handleSimulatedScan}
            disabled={isScanning}
            className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white py-2.5 px-3 rounded-xl font-bold text-xs transition-all shadow-md flex items-center justify-center space-x-2 disabled:opacity-50"
          >
            {isScanning ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Reading Chip...</span>
              </>
            ) : (
              <>
                <Zap className="w-4 h-4 fill-current text-amber-300" />
                <span>Simulate RFID Scan</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Status Feedback alert if any */}
      {scanStatus && (
        <div
          className={`p-2.5 rounded-xl text-xs flex items-center space-x-2 font-mono ${
            scanStatus.type === 'success'
              ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/40'
              : scanStatus.type === 'warning'
              ? 'bg-amber-950/60 text-amber-300 border border-amber-800/40'
              : 'bg-indigo-950/60 text-indigo-300 border border-indigo-800/40'
          }`}
        >
          {scanStatus.type === 'success' ? (
            <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0" />
          )}
          <span>{scanStatus.message}</span>
        </div>
      )}

      {/* Registered RFID Tags list */}
      <div>
        <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
          <span>Attached RFID Tag Chips ({tags.length}):</span>
          {tags.length > 0 && (
            <button
              type="button"
              onClick={() => onTagsChange([])}
              className="text-rose-400 hover:underline text-[11px]"
            >
              Clear All Tags
            </button>
          )}
        </div>

        {tags.length === 0 ? (
          <div className="border border-dashed border-slate-800 rounded-xl p-4 text-center text-xs text-slate-500">
            No RFID tags attached yet. Use manual entry or click <strong>Simulate RFID Scan</strong> above.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <span
                key={tag}
                className="bg-indigo-950 text-indigo-200 border border-indigo-700/50 text-xs font-mono px-3 py-1.5 rounded-lg flex items-center space-x-2 shadow-xs group"
              >
                <Radio className="w-3 h-3 text-indigo-400" />
                <span>{tag}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveTag(tag)}
                  className="text-slate-400 hover:text-rose-400 transition-colors ml-1"
                  title="Remove Tag"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ManualRfidScanner;
