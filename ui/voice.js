export async function record(onLimit) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    video: false,
  });
  let ctx;
  try {
    ctx = new AudioContext({ sampleRate: 16000 });
    await ctx.resume();
    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    const chunks = [];
    let stopped = false;
    processor.onaudioprocess = (e) => {
      const samples = e.inputBuffer.getChannelData(0);
      chunks.push(
        Int16Array.from(samples, (s) =>
          Math.round(Math.max(-1, Math.min(1, s)) * 32767),
        ),
      );
    };
    source.connect(processor);
    processor.connect(ctx.destination);
    const timeout = setTimeout(onLimit, 24000);
    return () => {
      if (stopped) return "";
      stopped = true;
      clearTimeout(timeout);
      processor.onaudioprocess = null;
      source.disconnect();
      processor.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      ctx.close();
      let bytes = "";
      for (const chunk of chunks)
        bytes += String.fromCharCode(...new Uint8Array(chunk.buffer));
      return btoa(bytes);
    };
  } catch (error) {
    stream.getTracks().forEach((t) => t.stop());
    if (ctx) await ctx.close();
    throw error;
  }
}
