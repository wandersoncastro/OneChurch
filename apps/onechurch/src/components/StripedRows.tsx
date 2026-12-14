import React from 'react';
import {type StyleProp,type ViewStyle} from 'react-native';
export const rowColor=(index:number)=>index%2?'#f3f6fb':'#ffffff';
export function StripedRows({children}:{children:React.ReactNode}){
 return <>{React.Children.toArray(children).map((child,index)=>React.isValidElement<{style?:StyleProp<ViewStyle>}>(child)?React.cloneElement(child,{style:[child.props.style,{backgroundColor:rowColor(index)}]}):child)}</>;
}
