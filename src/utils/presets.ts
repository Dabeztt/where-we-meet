import type { PresetGroup } from '../types';

export const PRESET_GROUPS: PresetGroup[] = [
  {
    id: 'hcm-4',
    label: 'Mẫu TP.HCM (4 người)',
    city: 'TP. Hồ Chí Minh',
    participants: [
      {
        name: 'Minh',
        address: 'Crescent Mall, Quận 7, TP.HCM',
        coords: { lat: 10.7292, lng: 106.7189 },
      },
      {
        name: 'Linh',
        address: 'Landmark 81, Bình Thạnh, TP.HCM',
        coords: { lat: 10.795, lng: 106.7218 },
      },
      {
        name: 'Huy',
        address: 'Sân bay Tân Sơn Nhất, Tân Bình, TP.HCM',
        coords: { lat: 10.8185, lng: 106.6588 },
      },
      {
        name: 'Thảo',
        address: 'Vạn Hạnh Mall, Quận 10, TP.HCM',
        coords: { lat: 10.7706, lng: 106.6699 },
      },
    ],
  },
  {
    id: 'hn-4',
    label: 'Mẫu Hà Nội (4 người)',
    city: 'Hà Nội',
    participants: [
      {
        name: 'An',
        address: 'Công viên Cầu Giấy, Cầu Giấy, Hà Nội',
        coords: { lat: 21.0285, lng: 105.7905 },
      },
      {
        name: 'Khánh',
        address: 'Times City, Hai Bà Trưng, Hà Nội',
        coords: { lat: 20.9954, lng: 105.8682 },
      },
      {
        name: 'Vy',
        address: 'Royal City, Thanh Xuân, Hà Nội',
        coords: { lat: 21.0031, lng: 105.8152 },
      },
      {
        name: 'Đức',
        address: 'Hồ Tây (Phủ Tây Hồ), Tây Hồ, Hà Nội',
        coords: { lat: 21.0575, lng: 105.8195 },
      },
    ],
  },
];
