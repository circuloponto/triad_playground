export default function Fret({
    note,
    index,
    stringIndex,
    isHighlighted,
    isSelected,
    isInNeckArea,
    isAreaHighlighted,
    isHoverPreview,
    suggestionColorIndex,
    approachMode,
    isSelectingNeckAreaTriad,
    isSelectingSuggestion,
    onClick,
    onMouseDown,
    onMouseMove,
    onMouseUp,
    onNeckAreaClick
}) {
    const isSuggestion = suggestionColorIndex >= 0;

    const classNames = [
        'fret',
        isHighlighted ? 'highlighted' : '',
        isSelected ? 'selected' : '',
        isInNeckArea ? 'in-neck-area' : '',
        isAreaHighlighted ? 'area-highlighted' : '',
        isHoverPreview ? 'hover-preview' : '',
        isSuggestion ? `suggestion suggestion-color-${Math.min(suggestionColorIndex, 7)}` : ''
    ].filter(Boolean).join(' ');

    const handleClick = () => {
        if (approachMode === 'neckArea' && isSelectingNeckAreaTriad) {
            onNeckAreaClick && onNeckAreaClick();
        } else if (approachMode === 'suggestions' && !isSelectingSuggestion) {
            onNeckAreaClick && onNeckAreaClick();
        } else if (approachMode === 'hover') {
            onNeckAreaClick && onNeckAreaClick();
        } else if (approachMode === 'carousel') {
            onNeckAreaClick && onNeckAreaClick();
        } else if (approachMode === 'progression') {
            onNeckAreaClick && onNeckAreaClick();
        } else if (approachMode !== 'neckArea') {
            onClick && onClick();
        }
    };

    const enableDragMouse = (approachMode === 'neckArea' && !isSelectingNeckAreaTriad) || (approachMode === 'suggestions' && isSelectingSuggestion);
    const enableHoverMouse = approachMode === 'hover' && isSelectingSuggestion;

    return (
        <div
            className={classNames}
            data-fret-number={index}
            data-string={stringIndex}
            data-highlighted={isHighlighted ? 'true' : 'false'}
            data-selected={isSelected ? 'true' : 'false'}
            data-suggestion={isSuggestion ? 'true' : 'false'}
            data-suggestion-color={isSuggestion ? suggestionColorIndex : undefined}
            onClick={handleClick}
            onMouseDown={enableDragMouse ? onMouseDown : undefined}
            onMouseMove={enableDragMouse ? onMouseMove : enableHoverMouse ? (e) => onMouseMove(e) : undefined}
            onMouseUp={enableDragMouse ? onMouseUp : undefined}
        >
            <span className="note">{note}</span>
        </div>
    )
}