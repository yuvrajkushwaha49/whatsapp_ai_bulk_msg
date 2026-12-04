import fallbackLogo from '../assets/logo1.png';

/**
 * Resolves the optional custom brand logo (`src/assets/logo.png`), which is
 * gitignored across environments, falling back to the tracked default asset so
 * production builds never fail when `logo.png` is absent on disk.
 */
const customLogos = import.meta.glob('../assets/logo.png', {
  eager: true,
  import: 'default'
});

const logoImg = customLogos['../assets/logo.png'] || fallbackLogo;

export default logoImg;
