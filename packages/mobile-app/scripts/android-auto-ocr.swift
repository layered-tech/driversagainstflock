#!/usr/bin/env swift

import Foundation
import CoreGraphics
import ImageIO
import Vision

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data("\(message)\n".utf8))
    exit(1)
}

func loadImage(at path: String) -> CGImage {
    let screenshotURL = URL(fileURLWithPath: path)

    guard
        let imageSource = CGImageSourceCreateWithURL(screenshotURL as CFURL, nil),
        let image = CGImageSourceCreateImageAtIndex(imageSource, 0, nil)
    else {
        fail("Could not read screenshot: \(screenshotURL.path)")
    }

    return image
}

func decodePixels(_ image: CGImage) -> ([UInt8], Int) {
    let bytesPerPixel = 4
    let bytesPerRow = image.width * bytesPerPixel
    var pixels = [UInt8](
        repeating: 0,
        count: image.height * bytesPerRow
    )
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    let bitmapInfo = CGBitmapInfo(
        rawValue: CGImageAlphaInfo.premultipliedLast.rawValue
    )

    guard
        let context = CGContext(
            data: &pixels,
            width: image.width,
            height: image.height,
            bitsPerComponent: 8,
            bytesPerRow: bytesPerRow,
            space: colorSpace,
            bitmapInfo: bitmapInfo.rawValue
        )
    else {
        fail("Could not decode screenshot pixels")
    }

    context.draw(
        image,
        in: CGRect(x: 0, y: 0, width: image.width, height: image.height)
    )

    return (pixels, bytesPerRow)
}

func parseCrop(_ values: ArraySlice<String>, image: CGImage) -> [Int] {
    let cropValues = values.map { Int($0) }

    guard cropValues.count == 4, cropValues.allSatisfy({ $0 != nil }) else {
        fail("Crop coordinates must be four integers")
    }

    let parsed = cropValues.map { $0! }
    let x = parsed[0]
    let y = parsed[1]
    let width = parsed[2]
    let height = parsed[3]

    guard
        x >= 0,
        y >= 0,
        width > 0,
        height > 0,
        x + width <= image.width,
        y + height <= image.height
    else {
        fail("Crop is outside the \(image.width)x\(image.height) screenshot")
    }

    return parsed
}

if CommandLine.arguments.count == 4, CommandLine.arguments[1] == "--route-pixels" {
    let image = loadImage(at: CommandLine.arguments[2])
    let data = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[3]))
    guard let probe = try JSONSerialization.jsonObject(with: data) as? [String: Any],
        let points = probe["points"] as? [[Double]],
        let color = probe["color"] as? [Int], color.count == 3,
        let radius = probe["radius"] as? Int, radius > 0, radius <= 32
    else { fail("Invalid route pixel probe") }
    let (pixels, stride) = decodePixels(image)
    var matchedPoints = [[Double]]()
    for point in points {
        guard point.count == 2, point.allSatisfy({ $0.isFinite }) else { fail("Invalid route point") }
        let cx = Int(point[0].rounded()), cy = Int(point[1].rounded())
        if cx < 0 || cy < 0 || cx >= image.width || cy >= image.height { continue }
        var matched = false
        for y in max(0, cy - radius)...max(0, min(image.height - 1, cy + radius)) {
            for x in max(0, cx - radius)...max(0, min(image.width - 1, cx + radius)) {
                let offset = y * stride + x * 4
                if (0..<3).allSatisfy({ abs(Int(pixels[offset + $0]) - color[$0]) <= 50 }) {
                    matched = true
                }
            }
        }
        if matched { matchedPoints.append(point) }
    }
    let xs = matchedPoints.map { $0[0] }, ys = matchedPoints.map { $0[1] }
    let span = hypot((xs.max() ?? 0) - (xs.min() ?? 0), (ys.max() ?? 0) - (ys.min() ?? 0))
    let result: [String: Any] = ["matched": matchedPoints.count, "total": points.count, "span": span]
    let output = try JSONSerialization.data(withJSONObject: result, options: [.sortedKeys])
    print(String(data: output, encoding: .utf8)!)
    exit(0)
}

if [3, 7].contains(CommandLine.arguments.count), CommandLine.arguments[1] == "--host-layout" {
    let image = loadImage(at: CommandLine.arguments[2])
    let crop = parseCrop(
        CommandLine.arguments.count == 7 ? CommandLine.arguments[3...6] :
            ["24", String(image.height - 64), "32", "36"][...], image: image)
    let (pixels, stride) = decodePixels(image)
    let width = crop[2], height = crop[3]
    var visited = Set<Int>()
    var gridDots = 0, dashboardButtons = 0
    func isWhite(_ x: Int, _ y: Int) -> Bool {
        let offset = (crop[1] + y) * stride + (crop[0] + x) * 4
        let r = Int(pixels[offset]), g = Int(pixels[offset + 1]), b = Int(pixels[offset + 2])
        return min(r, min(g, b)) > 200 && max(r, max(g, b)) - min(r, min(g, b)) < 30
    }
    for y in 0..<height {
        for x in 0..<width {
            let seed = y * width + x
            if visited.contains(seed) || !isWhite(x, y) { continue }
            var queue = [seed], cursor = 0
            var minX = x, maxX = x, minY = y, maxY = y
            visited.insert(seed)
            while cursor < queue.count {
                let point = queue[cursor], px = point % width, py = point / width
                cursor += 1
                minX = min(minX, px); maxX = max(maxX, px)
                minY = min(minY, py); maxY = max(maxY, py)
                for (dx, dy) in [(0, 1), (0, -1), (1, 0), (-1, 0)] {
                    let nx = px + dx, ny = py + dy
                    if nx < 0 || ny < 0 || nx >= width || ny >= height { continue }
                    let next = ny * width + nx
                    if !visited.contains(next) && isWhite(nx, ny) {
                        visited.insert(next); queue.append(next)
                    }
                }
            }
            let componentWidth = maxX - minX + 1, componentHeight = maxY - minY + 1
            if queue.count >= 6 && componentWidth <= 8 && componentHeight <= 8 { gridDots += 1 }
            if queue.count >= 80 && componentWidth >= 20 && componentHeight >= 20 { dashboardButtons += 1 }
        }
    }
    // The host shows the app-launcher grid in Dashboard and the two-pane Dashboard button in Fullscreen.
    let layout = gridDots == 9 && dashboardButtons == 0 ? "dashboard" :
        dashboardButtons == 1 && gridDots == 0 ? "fullscreen" : "unknown"
    let result: [String: Any] = ["layout": layout, "gridDots": gridDots, "dashboardButtons": dashboardButtons]
    let data = try! JSONSerialization.data(withJSONObject: result, options: [.sortedKeys])
    print(String(data: data, encoding: .utf8)!)
    exit(0)
}

if CommandLine.arguments.count == 7, ["--puck-pixels", "--sage-puck-pixels"].contains(CommandLine.arguments[1]) {
    let image = loadImage(at: CommandLine.arguments[2])
    let crop = parseCrop(CommandLine.arguments[3...6], image: image)
    let (pixels, stride) = decodePixels(image)
    let width = crop[2], height = crop[3]
    var visited = Set<Int>()
    var proof: [String: Any] = ["visible": false, "bluePixels": 0, "outlinePixels": 0]
    func rgb(_ x: Int, _ y: Int) -> (Int, Int, Int) {
        let offset = (crop[1] + y) * stride + (crop[0] + x) * 4
        return (Int(pixels[offset]), Int(pixels[offset + 1]), Int(pixels[offset + 2]))
    }
    func isPuckColor(_ x: Int, _ y: Int) -> Bool {
        let (red, green, blue) = rgb(x, y)
        if CommandLine.arguments[1] == "--sage-puck-pixels" {
            return green > 90 && green - red > 22 && green - blue > 10 && blue >= red
        }
        return blue > 100 && blue - red > 35 && blue - green > 12
    }
    for y in 0..<height {
        for x in 0..<width {
            let seed = y * width + x
            if visited.contains(seed) || !isPuckColor(x, y) { continue }
            var queue = [seed], cursor = 0
            visited.insert(seed)
            var minX = x, maxX = x, minY = y, maxY = y
            var outline = Set<Int>()
            while cursor < queue.count {
                let point = queue[cursor], px = point % width, py = point / width
                cursor += 1
                minX = min(minX, px); maxX = max(maxX, px)
                minY = min(minY, py); maxY = max(maxY, py)
                for dy in -2...2 {
                    for dx in -2...2 {
                        let nx = px + dx, ny = py + dy
                        if nx < 0 || ny < 0 || nx >= width || ny >= height { continue }
                        let (r, g, b) = rgb(nx, ny)
                        if min(r, min(g, b)) > 235 { outline.insert(ny * width + nx) }
                        if abs(dx) + abs(dy) == 1 && isPuckColor(nx, ny) && !visited.contains(ny * width + nx) {
                            visited.insert(ny * width + nx)
                            queue.append(ny * width + nx)
                        }
                    }
                }
            }
            // The default puck has a substantial blue body with a white outline.
            // Thin route lines and blue water touching the crop edge are not puck evidence.
            let bodyWidth = maxX - minX + 1
            let bodyHeight = maxY - minY + 1
            let filledFraction = Double(queue.count) / Double(bodyWidth * bodyHeight)
            // North-up can render a smaller arrow with fewer white outline pixels.
            let minimumOutlinePixels = min(150, max(120, 2 * (bodyWidth + bodyHeight)))
            if queue.count >= 80 && maxX - minX >= 18 && maxY - minY >= 15 &&
                maxX - minX <= 100 && maxY - minY <= 80 && outline.count >= minimumOutlinePixels &&
                filledFraction < 0.65 &&
                minX > 0 && minY > 0 && maxX < width - 1 && maxY < height - 1 {
                proof = ["visible": true, "bluePixels": queue.count, "outlinePixels": outline.count,
                         "bounds": [crop[0] + minX, crop[1] + minY, bodyWidth, bodyHeight]]
                break
            }
        }
        if proof["visible"] as? Bool == true { break }
    }
    if CommandLine.arguments[1] == "--sage-puck-pixels" { proof["bodyPixels"] = proof.removeValue(forKey: "bluePixels") }
    let data = try! JSONSerialization.data(withJSONObject: proof, options: [.sortedKeys])
    print(String(data: data, encoding: .utf8)!)
    exit(0)
}

if CommandLine.arguments.count == 7, CommandLine.arguments[1] == "--mean-luminance" {
    let image = loadImage(at: CommandLine.arguments[2])
    let values = parseCrop(CommandLine.arguments[3...6], image: image)
    let x = values[0]
    let y = values[1]
    let width = values[2]
    let height = values[3]
    let (pixels, bytesPerRow) = decodePixels(image)
    let bytesPerPixel = 4

    var luminanceTotal = 0.0

    for row in y..<(y + height) {
        for column in x..<(x + width) {
            let offset = row * bytesPerRow + column * bytesPerPixel
            let red = Double(pixels[offset]) / 255.0
            let green = Double(pixels[offset + 1]) / 255.0
            let blue = Double(pixels[offset + 2]) / 255.0
            luminanceTotal += 0.2126 * red + 0.7152 * green + 0.0722 * blue
        }
    }

    let meanLuminance = luminanceTotal / Double(width * height)
    print(String(format: "%.6f", meanLuminance))
    exit(0)
}

// Match the search glyph in the actual header. A cold host can move the
// shortcuts while restoring saved places or resizing the map pane.
if CommandLine.arguments.count == 8, CommandLine.arguments[1] == "--find-icon" {
    let image = loadImage(at: CommandLine.arguments[2])
    let icon = loadImage(at: CommandLine.arguments[3])
    let crop = parseCrop(CommandLine.arguments[4...7], image: image)
    guard crop[2] >= icon.width, crop[3] >= icon.height else { fail("Icon exceeds search area") }
    let (pixels, rowBytes) = decodePixels(image)
    let (reference, iconRowBytes) = decodePixels(icon)
    var bestScore = Double.infinity
    var bestX = 0, bestY = 0
    for y in stride(from: crop[1], through: crop[1] + crop[3] - icon.height, by: 2) {
        for x in stride(from: crop[0], through: crop[0] + crop[2] - icon.width, by: 2) {
            var difference = 0, samples = 0
            for dy in stride(from: 0, to: icon.height, by: 3) {
                for dx in stride(from: 0, to: icon.width, by: 3) {
                    let offset = (y + dy) * rowBytes + (x + dx) * 4
                    let target = dy * iconRowBytes + dx * 4
                    for channel in 0..<3 {
                        difference += abs(Int(pixels[offset + channel]) - Int(reference[target + channel]))
                    }
                    samples += 3
                }
            }
            let score = Double(difference) / Double(255 * samples)
            if score < bestScore {
                bestScore = score
                bestX = x + icon.width / 2
                bestY = y + icon.height / 2
            }
        }
    }
    if bestScore < 0.085 {
        print("{\"x\":\(bestX),\"y\":\(bestY)}")
    } else {
        print("null")
    }
    exit(0)
}

if CommandLine.arguments.count == 8,
    CommandLine.arguments[1] == "--mean-pixel-difference"
{
    let firstImage = loadImage(at: CommandLine.arguments[2])
    let secondImage = loadImage(at: CommandLine.arguments[3])

    guard
        firstImage.width == secondImage.width,
        firstImage.height == secondImage.height
    else {
        fail("Screenshots must have matching dimensions")
    }

    let values = parseCrop(CommandLine.arguments[4...7], image: firstImage)
    let x = values[0]
    let y = values[1]
    let width = values[2]
    let height = values[3]
    let (firstPixels, firstBytesPerRow) = decodePixels(firstImage)
    let (secondPixels, secondBytesPerRow) = decodePixels(secondImage)
    let bytesPerPixel = 4
    var differenceTotal = 0.0

    for row in y..<(y + height) {
        for column in x..<(x + width) {
            let firstOffset = row * firstBytesPerRow + column * bytesPerPixel
            let secondOffset = row * secondBytesPerRow + column * bytesPerPixel

            for channel in 0..<3 {
                differenceTotal += abs(
                    Double(firstPixels[firstOffset + channel])
                        - Double(secondPixels[secondOffset + channel])
                ) / 255.0
            }
        }
    }

    let meanDifference = differenceTotal / Double(width * height * 3)
    print(String(format: "%.6f", meanDifference))
    exit(0)
}

let findsTextBounds = CommandLine.arguments.count == 4 && CommandLine.arguments[1] == "--text-bounds"
let listsTextBounds = CommandLine.arguments.count == 3 && CommandLine.arguments[1] == "--observations"

guard CommandLine.arguments.count == 2 || findsTextBounds || listsTextBounds else {
    fail(
        "Usage: android-auto-ocr.swift <screenshot.png> | --mean-luminance <screenshot.png> <x> <y> <width> <height> | --mean-pixel-difference <first.png> <second.png> <x> <y> <width> <height>"
    )
}

let image = loadImage(at: CommandLine.arguments[findsTextBounds || listsTextBounds ? 2 : 1])

let request = VNRecognizeTextRequest()
let recognizesKeyboard = ProcessInfo.processInfo.environment["DAF_E2E_OCR_KEYBOARD"] == "1"
request.recognitionLevel = recognizesKeyboard ? .accurate : .fast
request.usesLanguageCorrection = !recognizesKeyboard
if recognizesKeyboard { request.minimumTextHeight = 0.005 }
request.recognitionLanguages = ["en-US"]

do {
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
} catch {
    fail("Vision OCR failed: \(error.localizedDescription)")
}

let observations = (request.results ?? []).sorted { first, second in
    let verticalDifference = first.boundingBox.midY - second.boundingBox.midY

    if abs(verticalDifference) > 0.02 {
        return verticalDifference > 0
    }

    return first.boundingBox.minX < second.boundingBox.minX
}

var textBounds: [[String: Any]] = []
for observation in observations {
    if let candidate = observation.topCandidates(1).first {
        if listsTextBounds {
            let bounds = observation.boundingBox
            textBounds.append(["text": candidate.string,
                "x": Int(bounds.midX * Double(image.width)),
                "y": Int((1 - bounds.midY) * Double(image.height)),
                "width": Int(bounds.width * Double(image.width)),
                "height": Int(bounds.height * Double(image.height))])
            continue
        }
        if findsTextBounds {
            if candidate.string.localizedCaseInsensitiveContains(CommandLine.arguments[3]) {
                let bounds = observation.boundingBox
                let result: [String: Any] = ["text": candidate.string,
                    "x": Int(bounds.midX * Double(image.width)),
                    "y": Int((1 - bounds.midY) * Double(image.height)),
                    "width": Int(bounds.width * Double(image.width)),
                    "height": Int(bounds.height * Double(image.height))]
                let data = try! JSONSerialization.data(withJSONObject: result, options: [.sortedKeys])
                print(String(data: data, encoding: .utf8)!)
                exit(0)
            }
            continue
        }
        print(candidate.string)
    }
}
if listsTextBounds && ProcessInfo.processInfo.environment["DAF_E2E_OCR_CARPLAY"] == "1" {
    // Native CarPlay cards can lose short action labels during full-display text segmentation.
    let regions = [
        CGRect(x: 0, y: Int(Double(image.height) * 0.7), width: Int(Double(image.width) * 0.65), height: image.height - Int(Double(image.height) * 0.7)),
        CGRect(x: Int(Double(image.width) * 0.18), y: Int(Double(image.height) * 0.08), width: Int(Double(image.width) * 0.64), height: Int(Double(image.height) * 0.6))
    ]
    for crop in regions {
        guard let card = image.cropping(to: crop) else { continue }
        let cardRequest = VNRecognizeTextRequest()
        cardRequest.recognitionLevel = .fast
        cardRequest.recognitionLanguages = ["en-US"]
        try VNImageRequestHandler(cgImage: card, options: [:]).perform([cardRequest])
        for observation in cardRequest.results ?? [] {
            guard let candidate = observation.topCandidates(1).first else { continue }
            let x = Int(crop.minX) + Int(observation.boundingBox.midX * Double(card.width))
            let y = Int(crop.minY) + Int((1 - observation.boundingBox.midY) * Double(card.height))
            let duplicate = textBounds.contains {
                ($0["text"] as? String)?.caseInsensitiveCompare(candidate.string) == .orderedSame &&
                abs(($0["x"] as? Int ?? 0) - x) < 16 && abs(($0["y"] as? Int ?? 0) - y) < 16
            }
            if !duplicate { textBounds.append(["text": candidate.string, "x": x, "y": y]) }
        }
    }
}
if listsTextBounds {
    let data = try! JSONSerialization.data(withJSONObject: textBounds, options: [.sortedKeys])
    print(String(data: data, encoding: .utf8)!)
}
if findsTextBounds { fail("Text was not found in screenshot: \(CommandLine.arguments[3])") }
