import { argv } from 'node:process';
import { archiveSession } from './sessions.mjs';

archiveSession(...argv.slice(2));
