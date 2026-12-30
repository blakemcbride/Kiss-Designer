# Kiss Designer Manual

## What Is Kiss Designer?

Kiss Designer is a browser-based visual HTML page designer that allows you to graphically create Kiss HTML files for both screens and popups. Rather than hand-coding HTML, you design your user interface through a drag-and-drop graphical interface. The system then generates the HTML file needed by your Kiss application.

Kiss Designer was built entirely with the [Kiss Web Development Framework](https://github.com/blakemcbride/Kiss) and supports all of the graphical elements provided by the Kiss system.

**Note:** Kiss Designer is currently a proof-of-concept (POC). It may be enhanced at a future date to fully realize its intended capabilities.

For additional reference, consult the standard Kiss framework documentation available at [https://blakemcbride.github.io/Kiss/manual/man](https://blakemcbride.github.io/Kiss/manual/man).

## Running Kiss Designer

Kiss Designer can be run in three ways:

1. **Normal development mode** -- build and run from source using the Kiss build system
2. **Portable zip distribution** -- a self-contained zip file that runs on any OS with Java
3. **Desktop application** -- a native window via Electron

Each method is described below.

---

## 1. Normal Development Mode

### Requirements

- Java JDK 17, 21, or 25+
- `JAVA_HOME` and `JRE_HOME` environment variables set correctly
- Internet connection (first build only, to download dependencies)

### Build and Run

**Linux / macOS:**

```bash
./bld develop
```

**Windows:**

```bash
bld develop
```

This single command downloads required libraries, builds the application, and starts both the backend server (port 9001) and the frontend development server (port 9000) with hot-reload enabled.

Open your browser to `http://localhost:9000`.

The ports are set by `portBase` in `src/main/precompiled/Tasks.java`.

The Kiss framework is in `libs/Kiss.jar`.  The build unpacks `src/main/frontend/kiss` and part of `src/main/frontend/lib` from it, so run a `bld` command once after a fresh checkout, and do not edit those files.  To upgrade Kiss, run `./upgrade-kiss <this directory>` in a clone of Kiss.

### Other Useful Commands

| Command | Description |
|---------|-------------|
| `./bld develop` | Build and run in the foreground |
| `./bld start-backend` | Build and run the backend in the background |
| `./bld start-frontend` | Run the frontend server in the background |
| `./bld stop-backend` | Stop the background backend |
| `./bld stop-frontend` | Stop the background frontend |
| `./bld build` | Full build without starting servers |
| `./bld war` | Create a deployable WAR file (`work/Kiss.war`) |
| `./bld dist` | Create the portable zip distribution (`work/KissDesigner.zip`) |
| `./bld clean` | Remove compiled files |
| `./bld realclean` | Remove compiled files, downloaded JARs, and Tomcat |

---

## 2. Portable Zip Distribution

This produces a single, cross-platform zip file that works on Windows, macOS, and Linux. End users do not need any build tools -- only Java.

### Requirements (to build the distribution)

- Same as Normal Development Mode above

### Building the Distribution

```bash
./bld dist
```

This creates `work/KissDesigner.zip` (approximately 47 MB).  It serves the application at `http://localhost:9001`.

### End User Requirements

- Java 17+

### End User Instructions

1. Unzip the file
2. Run `./start.sh` (Linux/macOS) or `start.bat` (Windows)
3. A browser opens automatically to the application
4. Run `./stop.sh` or `stop.bat` to shut down

---

## 3. Desktop Application (Electron)

This runs Kiss Designer as a native desktop application using Electron.

### Requirements

- Same as Normal Development Mode above
- Node.js and npm

### Installing Electron

```bash
npm install
```

### Building and Running

```bash
./bld build
npm start
```

This starts the Java backend and opens Kiss Designer in a native Electron window. Closing the window stops the backend automatically.

### Debug Mode

To enable developer tools in the Electron window, edit `start-electron.js` and change:

```javascript
const devMode = false;  // change to true
```

---

## Summary

| | Development | Zip Distribution | Desktop App |
|---|---|---|---|
| **Build tool required** | Yes (`bld`) | Yes (to build) | Yes (`bld` + npm) |
| **End user needs Java** | Yes | Yes | Yes |
| **End user needs Node.js** | No | No | No (bundled) |
| **Cross-platform** | Yes | Single zip for all | Separate build per OS |
| **Package size** | N/A | ~47 MB | ~150 MB+ |
