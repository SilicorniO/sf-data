#!/usr/bin/env node

import * as dotenv from 'dotenv';
import * as path from 'path';
import { parsePort, resolveProjectFolder, runInitMode, runUiMode } from './cli/CliModes';
import { createUiProgram } from './cli/UiProgram';

createUiProgram({
  runUi: ({ folder, port, open }) => {
    const cwd = resolveProjectFolder(folder);
    dotenv.config({ path: path.join(cwd, '.env') });
    runUiMode({ port: parsePort(port), cwd, openBrowser: open });
  },
  runInit: ({ folder }) => runInitMode(resolveProjectFolder(folder)),
}).parse();
