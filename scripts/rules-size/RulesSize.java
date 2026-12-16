import com.google.firebase.rules.lang.CompileResult;
import com.google.firebase.rules.lang.FirebaseRulesProtoCompiler;
import com.google.firebase.rules.lang.common.FirebaseRulesLangOptions;
import com.google.firebase.rules.v1.File;
import com.google.firebase.rules.v1.Source;
import com.google.protobuf.Descriptors;
import com.google.protobuf.Message;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.List;
import java.util.Map;

// Compiles a rules file with the Firestore emulator's own compiler and prints
// the size of the compiled ruleset without source positions. Firebase rejects
// rulesets whose compiled size is 256,000 bytes or more; on this repository the
// real figure has been about 1.5% above the number printed here.
public class RulesSize {
  static Message strip(Message m) {
    Message.Builder b = m.toBuilder();
    for (Map.Entry<Descriptors.FieldDescriptor, Object> e : m.getAllFields().entrySet()) {
      Descriptors.FieldDescriptor f = e.getKey();
      if (f.getJavaType() != Descriptors.FieldDescriptor.JavaType.MESSAGE) continue;
      if (f.getMessageType().getName().contains("SourcePosition")) { b.clearField(f); continue; }
      if (f.isRepeated()) {
        b.clearField(f);
        for (Object o : (List<?>) e.getValue()) b.addRepeatedField(f, strip((Message) o));
      } else b.setField(f, strip((Message) e.getValue()));
    }
    return b.build();
  }

  public static void main(String[] args) throws Exception {
    String src = new String(Files.readAllBytes(Paths.get(args[0])), "UTF-8");
    Source source = Source.newBuilder().addFiles(File.newBuilder().setName("firestore.rules").setContent(src)).build();
    FirebaseRulesLangOptions options = FirebaseRulesLangOptions.builder()
        .trySllFirst(true).typeCheck(FirebaseRulesLangOptions.TypeCheckAlgorithm.NONE)
        .allowLetBindings(true).allowImportStatements(false).allowMultiFileRulesets(false)
        .allowCrossServiceRules(true).allowTernaryOperator(true)
        .shadowedFieldWarnings(false).shadowedFunctionWarnings(false)
        .maximumExpressionSize(Integer.MAX_VALUE).build();
    CompileResult result = FirebaseRulesProtoCompiler.createStandalone(options).compile(source);
    if (result.hasCompilationError()) {
      System.err.println(result.getIssues());
      System.exit(2);
    }
    System.out.println(strip(result.getRulesetAst()).getSerializedSize());
  }
}
