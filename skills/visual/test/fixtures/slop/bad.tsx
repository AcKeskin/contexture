import { Inter } from 'next/font/google';

export function Hero() {
  return (
    <section className="relative">
      <div className="absolute -z-10 h-96 w-96 rounded-full bg-purple-500/30 blur-3xl" />
      <p className="text-xs uppercase tracking-widest text-gray-500">Platform</p>
      <h1 className="bg-gradient-to-r from-purple-600 to-blue-500 bg-clip-text text-transparent">Ship faster</h1>
      <h2 className="text-4xl">Built for <em className="font-serif italic">makers</em></h2>
      <p className="text-xs uppercase tracking-widest">Features</p>
      <p>Supercharge your workflow. Trusted by 10,000+ teams.</p>
      <p>Lorem ipsum dolor sit amet</p>
      <button className="bg-gradient-to-r from-pink-500 to-orange-500 transition-all">Start</button>
      <div onClick={() => go()}>Open</div>
      <input placeholder="Email" />
      <span className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
      <span>🚀 Fast</span>
      <span>01</span><span>02</span><span>03</span>
      <a tabIndex={3} href="/x">x</a>
      <div className="backdrop-blur-md" /><div className="backdrop-blur-xl" />
      <div className="border-l-4 border-blue-500 shadow-2xl animate-bounce">Note</div>
      <div className="shadow-violet-500/50 bg-grid">Glow</div>
      <button onClick={() => confirm('Delete this?') && remove()}>OK</button>
      <p>Oops, something went wrong. <a href="/help">Click here</a></p>
      <span className="text-sm opacity-60">Last synced</span>
    </section>
  );
}
