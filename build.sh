#!/bin/sh
set -eu
cd "$(dirname "$0")"

places="falls birches school windmill homes vet park florist courtyard bookshop station lake bakehouse market clocktower inn alley theater palmhouse makers garden museum orchard sweets music harbor"
street="way1 way2 way3 way4 way5"
guests="sea1 sea2 sea3 sea4 sea5 sky1 sky2 sky3 eve1 eve2"
country="west1 west2 east1 east2"

what=${1:-page}
[ $# -gt 0 ] && shift
blood=$(command -v blood || echo "$HOME/.blood/bin/blood")
linker=$(command -v wasm-ld || echo "$PWD/.tools/lld/bin/wasm-ld")
export BLOOD_WASM_LD="${BLOOD_WASM_LD:-$linker}"
bake=.tools/bake
mkdir -p .tools page pictures

ink() {
    "$blood" build town.web --target wasm32-unknown-unknown --emit cdylib -o .tools/ink.wasm
    "$bake" ink page .tools/ink.wasm
    "$bake" loading page
    "$bake" icon page/icon.png
}

draw() {
    case " $country " in *" $1 "*) ;; *) "$bake" cast page "$1" ;; esac
    case " $street $guests " in *" $1 "*) return ;; esac
    "$bake" page page "$1"
    case " $country " in *" $1 "*) ;; *) for kind in night dusk air; do "$bake" chart page $kind "$1"; done ;; esac
    for kind in north glow heaven reef; do "$bake" chart page $kind "$1"; done
}

notes() {
    [ -d .tools/notes ] || { echo "The music needs recordings of single notes in .tools/notes: see the README" >&2; exit 1; }
}

BLOOD_CPU=native "$blood" build town.bake.main -o "$bake"

case $what in
    tools) ;;
    ink) ink ;;
    styles) "$bake" styles page ;;
    page)
        [ $# -gt 0 ] || { ink; "$bake" styles page; set -- $places $street $guests $country; }
        while [ $# -gt 0 ]; do
            draw "$1" & one=$!
            if [ $# -gt 1 ]; then draw "$2" & wait $!; shift; fi
            wait $one
            shift
        done ;;
    pictures)
        "$bake" share page/share.jpg
        "$bake" view pictures/town.jpg 2400 680 1 falls:29.79:4.55:70.8:0 station:-6.24:4.55:70.8:0 alley:-2.96:4.55:70.8:0 orchard:1.71:4.55:70.8:0 ;;
    music) notes; "$bake" score izlune.wav ;;
    film)
        notes
        ffmpeg=${FFMPEG:-$(command -v ffmpeg || true)}
        [ -n "$ffmpeg" ] || { echo "The film needs ffmpeg: install it, or set FFMPEG to its path" >&2; exit 1; }
        "$bake" score izlune.wav
        "$bake" film 75.12 | "$ffmpeg" -y -v error -f rawvideo -pix_fmt rgb24 -s 1200x1200 -r 60 -i - -i izlune.wav \
            -vf "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709" \
            -c:v libx264 -profile:v high -preset slow -crf 15 -maxrate 24M -bufsize 48M \
            -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
            -c:a aac -b:a 320k -movflags +faststart -shortest izlune.mp4 ;;
    *) echo "usage: ./build.sh [page [PLACE ..] | ink | styles | pictures | music | film | tools]" >&2; exit 1 ;;
esac

chmod -R a+rX page pictures
