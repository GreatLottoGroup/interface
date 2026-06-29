import dayjs from 'dayjs'

export function dateFormatLocalWithoutZone(date) {
    return dayjs(date).format('YYYY-MM-DD HH:mm:ss');
}

