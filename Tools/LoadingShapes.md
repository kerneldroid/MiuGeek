# Loading Indicator geometry

The extension requires no Java installation, AndroidX runtime, esbuild, or remote resource. The small generated ES module `MiuGeek/mini-material3/loading-shapes.js` is already included. Regenerate only to update the AndroidX outline geometry.

`LoadingShapes.java` uses the AndroidX Graphics Shapes API to serialize the actual matched cubic endpoints produced by `Morph`, in the exact seven-shape order defined by the official indeterminate Compose loader. A small extraction of the AndroidX shape parameters builds the source polygons. The Java tool reuses the base64 encoding in `Shapes.java`; the existing `assets/paths.js` palette curves are not changed.

From the package root, place the following JARs in a separate directory and set `CP` to their classpath:

* [androidx.graphics:graphics-shapes-desktop:1.1.0](https://dl.google.com/dl/android/maven2/androidx/graphics/graphics-shapes-desktop/1.1.0/graphics-shapes-desktop-1.1.0.jar)
* [androidx.collection:collection-jvm:1.5.0](https://dl.google.com/dl/android/maven2/androidx/collection/collection-jvm/1.5.0/collection-jvm-1.5.0.jar)
* [org.jetbrains.kotlin:kotlin-stdlib:2.2.21](https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-stdlib/2.2.21/kotlin-stdlib-2.2.21.jar)

```sh
mkdir -p /tmp/miugeek-loading-classes
javac -cp "$CP" -d /tmp/miugeek-loading-classes Tools/Shapes.java Tools/LoadingShapes.java
java -cp "/tmp/miugeek-loading-classes:$CP" LoadingShapes > /tmp/miugeek-loading-shapes.js
cmp /tmp/miugeek-loading-shapes.js MiuGeek/mini-material3/loading-shapes.js
```

Tested with Eclipse Java Compiler 3.40.0 on OpenJDK 21. The geometry library and JARs are build-time only. See `MiuGeek/NOTICE.md` for the official pinned Compose sources and terms. Animation scheduling and reduced-motion handling are web adaptations.
