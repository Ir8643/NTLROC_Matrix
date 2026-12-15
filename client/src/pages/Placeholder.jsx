import { Typography } from '@mui/material';

export function Placeholder({ title }) {
  return (
    <>
      <Typography variant="h4" sx={{ mb: 2 }}>{title}</Typography>
      <Typography color="text.secondary">Coming in the next step.</Typography>
    </>
  );
}
