import { Column, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, openURL, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

export interface NextScriptProps {
  title: string;
  /** Dates and not "in 2 days": Android redraws the widget only when the app runs, and a date stays true. */
  due: string;
  streak: string;
  url: string;
}

const NextScript = (props: NextScriptProps, environment: WidgetEnvironment) => {
  'widget';
  const dark = environment.colorScheme === 'dark';
  const text = dark ? '#EDF1F3' : '#0C1C26';
  const quiet = dark ? '#95A3AB' : '#55646D';
  return (
    <Column modifiers={[fillMaxSize(), background(dark ? '#14191C' : '#FFFFFF'), cornerRadius(22), paddingAll(16), openURL(props.url)]}>
      <Text color={dark ? '#64C3CC' : '#0E6670'} style={{ fontSize: 12, fontWeight: '500' }} maxLines={1}>{props.due}</Text>
      <Spacer modifiers={[height(4)]} />
      <Text color={text} style={{ fontSize: 16, fontWeight: '700' }} maxLines={2} modifiers={[fillMaxWidth()]}>{props.title}</Text>
      <Spacer modifiers={[height(8)]} />
      <Text color={quiet} style={{ fontSize: 12 }} maxLines={1}>{props.streak}</Text>
    </Column>
  );
};

export default createWidget<NextScriptProps>('NextScriptWidget', NextScript, {
  title: 'Open ScriptVault', due: 'Next script', streak: 'Your streak shows here', url: 'scriptvault://',
});
