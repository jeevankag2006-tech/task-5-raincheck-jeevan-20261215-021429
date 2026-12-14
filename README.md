# Rain Check

**Workora App Development · Task 5 — Online Data App with Offline Handling**  
**Developer:** Jeevan V · **Version:** 1.0.0

![Expo](https://img.shields.io/badge/Expo-SDK_58-000020?logo=expo)
![React Native](https://img.shields.io/badge/React_Native-0.88.2-20232A?logo=react)
![Checks](https://img.shields.io/badge/Original_checker-23%2F23_passed-brightgreen)

**Screen recording:** Pending real Android recording and publication.

## Overview

A 16-day weather forecast app for eight Indian cities using the key-free Open-Meteo API, with a last-good forecast cache and network failure handling.

## Key features

- Scroll a daily forecast list with weather descriptions and rainfall probability.
- Choose a city and pull down to refresh.
- Show a loading indicator and retry action.
- Cache last successful forecasts by city in AsyncStorage.
- Time out requests, distinguish offline and service errors, and label cached data with its saved time.

## Architecture

City selection → fetch with AbortController → parse response → state / city-specific cache → FlatList.

## Technology

React Native, Expo SDK 58, JavaScript and React hooks. Native dependencies are aligned with the Expo SDK by the setup script. AsyncStorage for local persistence. 

## Getting started

Prerequisites: Node.js 22.13 or newer (compatible LTS recommended), npm, a compatible Expo Go app or Android emulator. Git and GitHub CLI are required for publication. From the project folder:

```bash
bash scripts/setup.sh
npm test
npm start
```

Scan the Expo QR code in Expo Go while the phone and computer share a network, or launch an Android emulator and press `a` in the Expo terminal. No API keys are required for these apps.

## Project structure

```text
App.js                 Application entry and UI/navigation
index.js               Expo registration
app.json               App configuration
package.json           Dependencies and scripts
src/                   Screens, components and pure logic
check.mjs              Original Workora automated checker
scripts/               Setup, recording and publishing tools
docs/check-results.txt Original checker results
.github/workflows/     Automated checks on GitHub
```

## Quality assurance

**23/23 checks passed** using the unmodified Workora checker on Node.js 22.16.0. See [test output](docs/check-results.txt). These checks verify required source patterns and pure logic; they do not replace native runtime testing. Dependency installation and actual Android testing were not performed in the packaging environment.

### Manual acceptance test

Open the app online, switch cities, pull to refresh, disable internet, refresh again to demonstrate a saved forecast and timestamp. Re-enable internet afterwards.

## Record and publish

With the app running on an unlocked Android phone or emulator connected to ADB, run `bash scripts/record-demo.sh` from another Terminal tab. Follow the prompt to demonstrate the app; review the MP4. Run `bash scripts/publish.sh` to create or update the public repository with the demo and README link. Workora may require a separate publicly viewable recording link even when GitHub hosts the video.

## Credits

Built by Jeevan V using the supplied Workora App Development Task 5 starter kit. Original checker preserved. The project is an educational internship deliverable.
