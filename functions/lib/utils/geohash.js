"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.encodeGeohash = encodeGeohash;
const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';
function encodeGeohash(lat, lon, precision = 8) {
    let isEven = true;
    let latRange = [-90, 90];
    let lonRange = [-180, 180];
    let hash = '';
    let bit = 0;
    let ch = 0;
    while (hash.length < precision) {
        if (isEven) {
            const mid = (lonRange[0] + lonRange[1]) / 2;
            if (lon > mid) {
                ch |= (1 << (4 - bit));
                lonRange[0] = mid;
            }
            else {
                lonRange[1] = mid;
            }
        }
        else {
            const mid = (latRange[0] + latRange[1]) / 2;
            if (lat > mid) {
                ch |= (1 << (4 - bit));
                latRange[0] = mid;
            }
            else {
                latRange[1] = mid;
            }
        }
        isEven = !isEven;
        if (bit < 4) {
            bit++;
        }
        else {
            hash += BASE32[ch];
            bit = 0;
            ch = 0;
        }
    }
    return hash;
}
//# sourceMappingURL=geohash.js.map