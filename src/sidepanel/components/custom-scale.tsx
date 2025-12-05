export const CustomScale = (props: { scale: number }) => {
    const { scale } = props;
    const min = parseInt(scale / 60 + '');
    const second = (scale % 60 + '').padStart(2, '0');
    return <span className='text-xs text-muted-foreground'> {`${min}:${second}`} </span>
}
