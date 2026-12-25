// Optional, macOS only: names what is in each picture with Apple's built-in Vision, on this computer.
// Usage: osascript -l JavaScript scenes.js FILE...   Prints one line per picture: label:confidence ...
ObjC.import('Vision');
function run(files) {
  return files.map(path => {
    const request = $.VNClassifyImageRequest.alloc.init;
    const handler = $.VNImageRequestHandler.alloc.initWithURLOptions($.NSURL.fileURLWithPath(path), $({}));
    if (!handler.performRequestsError($([request]), null)) return 'failed';
    const found = ['ok'], results = request.results;
    for (let i = 0; i < results.count; i++) {
      const r = results.objectAtIndex(i);
      if (r.confidence >= 0.1) found.push(ObjC.unwrap(r.identifier) + ':' + r.confidence.toFixed(2));
    }
    return found.join(' ');
  }).join('\n');
}
