#!/usr/bin/env node
import { runCli } from '../src/cli.js';

runCli(process.argv).then((code) => {
  if (code && code !== 0) process.exit(code);
});
