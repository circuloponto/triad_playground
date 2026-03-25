import Fret from "./fret"

export default function String({
    string,
    index,
    highlightedPositions,
    selectedPositions,
    areaHighlightedPositions,
    hoverPreviewPositions,
    neckArea,
    suggestedTriads,
    onFretClick,
    onFretInteraction,
    approachMode,
    isSelectingNeckAreaTriad,
    isSelectingSuggestion
}) {

    return (
        <div className="string">
            {string.map((note, fretIndex) => {
                const isHighlighted = highlightedPositions?.some(
                    pos => pos.string === index && pos.fret === fretIndex
                );
                const isSelected = selectedPositions?.some(
                    pos => pos.string === index && pos.fret === fretIndex
                );
                const isInNeckArea = neckArea &&
                    index >= neckArea.minString &&
                    index <= neckArea.maxString &&
                    fretIndex >= neckArea.minFret &&
                    fretIndex <= neckArea.maxFret;
                const isAreaHighlighted = areaHighlightedPositions?.some(
                    pos => pos.string === index && pos.fret === fretIndex
                );
                const isHoverPreview = hoverPreviewPositions?.some(
                    pos => pos.string === index && pos.fret === fretIndex
                );

                // Find suggestion color for this position
                let suggestionColorIndex = -1;
                if (suggestedTriads && suggestedTriads.length > 0) {
                    const matchingSuggestion = suggestedTriads.find(suggestion =>
                        suggestion.positions.some(pos => pos.string === index && pos.fret === fretIndex)
                    );
                    if (matchingSuggestion) {
                        suggestionColorIndex = matchingSuggestion.colorIndex;
                    }
                }

                return (
                    <Fret
                        key={fretIndex}
                        note={note}
                        index={fretIndex}
                        stringIndex={index}
                        isHighlighted={isHighlighted}
                        isSelected={isSelected}
                        isInNeckArea={isInNeckArea}
                        isAreaHighlighted={isAreaHighlighted}
                        isHoverPreview={isHoverPreview}
                        suggestionColorIndex={suggestionColorIndex}
                        approachMode={approachMode}
                        isSelectingNeckAreaTriad={isSelectingNeckAreaTriad}
                        isSelectingSuggestion={isSelectingSuggestion}
                        onClick={() => onFretClick && onFretClick(index, fretIndex, note)}
                        onMouseDown={() => onFretInteraction && onFretInteraction(index, fretIndex, note, 'mousedown')}
                        onMouseMove={(e) => onFretInteraction && onFretInteraction(index, fretIndex, note, 'mousemove', e)}
                        onMouseUp={() => onFretInteraction && onFretInteraction(index, fretIndex, note, 'mouseup')}
                        onNeckAreaClick={() => onFretInteraction && onFretInteraction(index, fretIndex, note, 'click')}
                    />
                );
            })}
        </div>
    )
}