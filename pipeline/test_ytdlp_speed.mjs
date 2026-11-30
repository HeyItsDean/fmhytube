import { exec } from 'node:child_process';
import util from 'node:util';

const execPromise = util.promisify(exec);

const samplePlaylists = [
  { name: 'Curious Archive', list: 'UUweDKPSF65wRw5VHFUJYiow' },
  { name: '3Blue1Brown', list: 'UUSYO_jab_esuFRV4b17AJtA' },
  { name: 'Technology Connections', list: 'UUy0tKL1T7wFoYcxCe0xjN6Q' },
];

async function run() {
  for (const item of samplePlaylists) {
    const t0 = Date.now();
    try {
      const { stdout } = await execPromise(
        `yt-dlp --no-warnings --flat-playlist --print "%(id)s\t%(title)s\t%(duration)s" "https://www.youtube.com/playlist?list=${item.list}"`,
        { maxBuffer: 10 * 1024 * 1024 }
      );
      const lines = stdout.trim().split('\n').filter(Boolean);
      console.log(`${item.name}: ${lines.length} videos extracted in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    } catch (e) {
      console.log(`${item.name} error:`, e.message);
    }
  }
}

run();
