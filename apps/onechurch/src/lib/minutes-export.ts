import * as Print from 'expo-print';
import type {MinuteEvent,ServiceMinute} from './minutes';
import {minutesHtml} from './minutes-html';
export async function printMinutes(event:MinuteEvent,congregation:string,doc:ServiceMinute){await Print.printAsync({html:minutesHtml(event,congregation,doc)});}
