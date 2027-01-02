// Cuts the person out of pictures with what every Mac already has (macOS 12 or newer). Nothing is installed, nothing leaves the computer.
//   osascript -l JavaScript person.js <folder of 00001.jpg ...> <folder for the masks> <first> <last>
ObjC.import('Foundation'); ObjC.import('Vision'); ObjC.import('CoreImage'); ObjC.import('CoreGraphics');
function run([from, to, first, last]) {
  const ask = $.VNGeneratePersonSegmentationRequest.alloc.init; ask.qualityLevel = 0; ask.outputPixelFormat = 0x4C303038;
  const look = $.VNSequenceRequestHandler.alloc.init, draw = $.CIContext.context, grey = $.CGColorSpaceCreateWithName($.kCGColorSpaceLinearGray), url = f => $.NSURL.fileURLWithPath(f);
  for (let i = Number(first); i <= Number(last); i++) {
    const name = String(i).padStart(5, '0') + '.jpg', wrong = $();
    if (!look.performRequestsOnImageURLError($([ask]), url(`${from}/${name}`), wrong)) throw Error(ObjC.unwrap(wrong.localizedDescription));
    draw.writeJPEGRepresentationOfImageToURLColorSpaceOptionsError($.CIImage.imageWithCVPixelBuffer(ask.results.objectAtIndex(0).pixelBuffer), url(`${to}/${name}`), grey, $({}), wrong);
  }
  return 'done';
}
